import "dotenv/config";
import express from "express";
import path from "node:path";
import fs from "node:fs";
import os from "node:os";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import OpenAI, { toFile } from "openai";
import makeWASocket, {
  DisconnectReason,
  useMultiFileAuthState,
  downloadMediaMessage
} from "@whiskeysockets/baileys";
import { Boom } from "@hapi/boom";
import P from "pino";
import QRCode from "qrcode";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "2mb" }));
app.use(express.static(path.join(__dirname, "..", "public")));

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, "..", "data");
const AUTH_DIR = path.join(DATA_DIR, "whatsapp-auth");
const DB_FILE = path.join(DATA_DIR, "conversations.json");
const ADMIN_FILE = path.join(DATA_DIR, "admin-credentials.json");
fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(AUTH_DIR, { recursive: true });

const openai = process.env.OPENAI_API_KEY ? new OpenAI({ apiKey: process.env.OPENAI_API_KEY }) : null;
const logger = P({ level: process.env.LOG_LEVEL || "silent" });

let sock = null;
let latestQr = null;
let connectionState = "starting";
let reconnectTimer = null;
let isConnecting = false;
const processing = new Set();

function readDb() {
  try {
    const db = JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
    return { enabled: true, paused: {}, conversations: {}, processed: [], ...db };
  } catch {
    return { enabled: process.env.AUTO_REPLY_ENABLED !== "false", paused: {}, conversations: {}, processed: [] };
  }
}
function writeDb(db) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), { mode: 0o600 });
}
const authAttempts = new Map();
function readAdminCredentials() {
  try { return JSON.parse(fs.readFileSync(ADMIN_FILE, "utf8")); } catch { return null; }
}
function adminConfigured() { return Boolean(process.env.ADMIN_PASSWORD || readAdminCredentials()?.salt); }
function verifyAdminPassword(supplied) {
  if (process.env.ADMIN_PASSWORD) {
    const a = Buffer.from(String(supplied)); const b = Buffer.from(process.env.ADMIN_PASSWORD);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }
  const saved = readAdminCredentials();
  if (!saved?.salt || !saved?.hash) return false;
  const actual = crypto.scryptSync(String(supplied), saved.salt, 64);
  const expected = Buffer.from(saved.hash, "hex");
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}
function admin(req, res, next) {
  const supplied = String(req.headers["x-admin-password"] || "");
  const ip = req.ip || req.socket.remoteAddress || "unknown";
  const now = Date.now();
  const attempt = authAttempts.get(ip) || { count: 0, until: 0 };
  if (attempt.until > now) return res.status(429).json({ error: "Muitas tentativas. Aguarde alguns minutos." });
  if (!adminConfigured() || !verifyAdminPassword(supplied)) {
    attempt.count += 1;
    if (attempt.count >= 8) { attempt.count = 0; attempt.until = now + 5 * 60 * 1000; }
    authAttempts.set(ip, attempt);
    return res.status(401).json({ error: "Acesso não autorizado." });
  }
  authAttempts.delete(ip);
  next();
}
function cleanText(v) { return String(v || "").trim().slice(0, 5000); }
function jidToPhone(jid) { return String(jid || "").split("@")[0].split(":")[0].replace(/\D/g, ""); }
function getText(msg) {
  const m = msg.message || {};
  return m.conversation ||
    m.extendedTextMessage?.text ||
    m.imageMessage?.caption ||
    m.videoMessage?.caption ||
    m.documentMessage?.caption ||
    "";
}
function getKind(msg) {
  const m = msg.message || {};
  if (m.audioMessage) return "audio";
  if (m.imageMessage) return "image";
  if (m.conversation || m.extendedTextMessage?.text) return "text";
  return "unsupported";
}
async function getMediaBuffer(msg) {
  return await downloadMediaMessage(msg, "buffer", {}, {
    logger,
    reuploadRequest: sock?.updateMediaMessage
  });
}
async function transcribeAudio(buffer, mimetype = "audio/ogg") {
  if (!openai) throw new Error("OPENAI_API_KEY não configurada.");
  const ext = mimetype.includes("mp4") ? "m4a" : mimetype.includes("mpeg") ? "mp3" : "ogg";
  const file = await toFile(buffer, `audio.${ext}`, { type: mimetype });
  const result = await openai.audio.transcriptions.create({
    file,
    model: process.env.OPENAI_TRANSCRIPTION_MODEL || "gpt-transcribe"
  });
  return cleanText(result.text);
}
async function analyzeImage(buffer, mimetype = "image/jpeg") {
  if (!openai) throw new Error("OPENAI_API_KEY não configurada.");
  const dataUrl = `data:${mimetype};base64,${buffer.toString("base64")}`;
  const response = await openai.chat.completions.create({
    model: process.env.OPENAI_MODEL || "gpt-4o-mini",
    messages: [{ role: "user", content: [
      { type: "text", text: "Descreva esta imagem de forma objetiva para que eu possa responder à pessoa que a enviou." },
      { type: "image_url", image_url: { url: dataUrl } }
    ] }],
    max_tokens: 350
  });
  return cleanText(response.choices[0]?.message?.content);
}
async function createReply(contactName, userText, history) {
  if (!openai) throw new Error("OPENAI_API_KEY não configurada.");
  const system = [
    process.env.SYSTEM_PROMPT || "Você é um assistente virtual pessoal, educado e objetivo.",
    `Nome do assistente: ${process.env.ASSISTANT_NAME || "Assistente"}.`,
    `Nome do proprietário: ${process.env.OWNER_NAME || "Proprietário"}.`,
    `Nome ou identificação do contato: ${contactName}.`,
    "Responda em português do Brasil, a menos que a pessoa use outro idioma.",
    "Deixe claro que é um assistente virtual; nunca finja ser o proprietário.",
    "Não invente fatos, opiniões, compromissos, localização ou informações pessoais do proprietário.",
    "Para decisões, promessas ou dados pessoais que não estejam no contexto, diga que precisa confirmar com o proprietário.",
    "Se a pessoa pedir para parar as respostas automáticas, respeite imediatamente.",
    "Seja natural, cordial, breve e não envie mensagens em excesso."
  ].join("\n");
  const messages = [
    { role: "system", content: system },
    ...history.slice(-18).map(m => ({ role: m.role, content: m.content })),
    { role: "user", content: userText }
  ];
  const completion = await openai.chat.completions.create({
    model: process.env.OPENAI_MODEL || "gpt-4o-mini",
    messages,
    temperature: 0.65,
    max_tokens: 400
  });
  return cleanText(completion.choices[0]?.message?.content) || "Não consegui formular uma resposta agora.";
}
async function textToSpeech(text) {
  const response = await openai.audio.speech.create({
    model: process.env.OPENAI_TTS_MODEL || "gpt-4o-mini-tts",
    voice: process.env.OPENAI_TTS_VOICE || "alloy",
    input: text,
    instructions: "Fale em português brasileiro, com voz natural, simpática e clara."
  });
  return Buffer.from(await response.arrayBuffer());
}
async function sendReply(jid, text, inputKind) {
  const mode = (process.env.AUDIO_REPLY_MODE || "same").toLowerCase();
  const sendVoice = mode === "voice" || (mode === "same" && inputKind === "audio");
  if (sendVoice && openai) {
    const audio = await textToSpeech(text);
    await sock.sendMessage(jid, { audio, mimetype: "audio/mpeg", ptt: true });
  } else {
    await sock.sendMessage(jid, { text });
  }
}
function appendMessage(db, phone, name, role, content, extra = {}) {
  const c = db.conversations[phone] || { name, messages: [], auto: true, updatedAt: null };
  c.name = name || c.name || phone;
  c.messages.push({ role, content, at: new Date().toISOString(), ...extra });
  c.messages = c.messages.slice(-300);
  c.updatedAt = new Date().toISOString();
  db.conversations[phone] = c;
  return c;
}
function stopRequested(text) {
  return /^(parar|pare|pausa|não responda|nao responda|desativar bot|parar bot|stop)$/i.test(text.trim());
}
async function processIncoming(msg) {
  if (!msg?.message || msg.key?.fromMe || msg.key?.remoteJid?.endsWith("@g.us") || msg.key?.remoteJid?.endsWith("@broadcast")) return;
  const jid = msg.key.remoteJid;
  const phone = jidToPhone(jid);
  if (!phone || processing.has(msg.key.id)) return;
  processing.add(msg.key.id);
  try {
    const db = readDb();
    if (db.processed.includes(msg.key.id)) return;
    db.processed.push(msg.key.id);
    db.processed = db.processed.slice(-1000);

    const kind = getKind(msg);
    let text = cleanText(getText(msg));
    if (kind === "audio") {
      const buffer = await getMediaBuffer(msg);
      text = await transcribeAudio(buffer, msg.message.audioMessage.mimetype || "audio/ogg");
      if (!text) text = "A pessoa enviou um áudio, mas não foi possível identificar a fala.";
    } else if (kind === "image") {
      const buffer = await getMediaBuffer(msg);
      const description = await analyzeImage(buffer, msg.message.imageMessage.mimetype || "image/jpeg");
      text = `A pessoa enviou uma imagem. Descrição: ${description || "Não foi possível analisar a imagem."}`;
    } else if (kind !== "text") {
      text = "A pessoa enviou uma mensagem em formato não suportado nesta versão.";
    }

    const name = msg.pushName || phone;
    appendMessage(db, phone, name, "user", text, { kind });
    const conversation = db.conversations[phone];

    if (stopRequested(text)) {
      conversation.auto = false;
      const acknowledgement = "Tudo bem. Vou pausar as respostas automáticas nesta conversa. Para reativar, o proprietário poderá fazer isso pelo painel.";
      appendMessage(db, phone, name, "assistant", acknowledgement);
      writeDb(db);
      await sock.sendMessage(jid, { text: acknowledgement });
      return;
    }

    if (!db.enabled || !conversation.auto || db.paused[phone]) {
      writeDb(db);
      return;
    }

    const history = conversation.messages.slice(0, -1);
    const reply = await createReply(name, text, history);
    appendMessage(db, phone, name, "assistant", reply);
    writeDb(db);
    await sendReply(jid, reply, kind);
  } catch (error) {
    console.error("Falha ao processar mensagem:", error.message);
    const db = readDb();
    appendMessage(db, phone, phone, "system", `Falha no atendimento: ${error.message}`);
    writeDb(db);
  } finally {
    processing.delete(msg.key.id);
  }
}
async function connectWhatsApp() {
  if (isConnecting) return;
  isConnecting = true;
  try {
    const { state, saveCreds } = await useMultiFileAuthState(AUTH_DIR);
    sock = makeWASocket({
      auth: state,
      logger,
      printQRInTerminal: false,
      markOnlineOnConnect: false,
      syncFullHistory: false,
      browser: ["Assistente Pessoal IA", "Chrome", "1.0.0"]
    });
    sock.ev.on("creds.update", saveCreds);
    sock.ev.on("connection.update", async (update) => {
      const { connection, lastDisconnect, qr } = update;
      if (qr) {
        latestQr = await QRCode.toDataURL(qr, { width: 300, margin: 2 });
        connectionState = "scan_qr";
      }
      if (connection === "open") {
        latestQr = null;
        connectionState = "connected";
        console.log("WhatsApp conectado.");
      }
      if (connection === "close") {
        const statusCode = new Boom(lastDisconnect?.error)?.output?.statusCode;
        const loggedOut = statusCode === DisconnectReason.loggedOut;
        connectionState = loggedOut ? "logged_out" : "disconnected";
        latestQr = null;
        if (!loggedOut) {
          clearTimeout(reconnectTimer);
          reconnectTimer = setTimeout(() => {
            isConnecting = false;
            connectWhatsApp().catch(err => console.error("Reconexão falhou:", err.message));
          }, 5000);
        }
      }
    });
    sock.ev.on("messages.upsert", async ({ messages, type }) => {
      if (type !== "notify") return;
      for (const msg of messages) await processIncoming(msg);
    });
  } catch (error) {
    connectionState = "error";
    console.error("Erro ao iniciar WhatsApp:", error.message);
    clearTimeout(reconnectTimer);
    reconnectTimer = setTimeout(() => {
      isConnecting = false;
      connectWhatsApp().catch(() => {});
    }, 10000);
  } finally {
    isConnecting = false;
  }
}

// Configuração inicial: a primeira senha é salva com hash no disco persistente.
app.get("/api/setup-status", (_, res) => res.json({ needsSetup: !adminConfigured() }));
app.post("/api/setup-admin", (req, res) => {
  if (adminConfigured()) return res.status(409).json({ error: "A senha administrativa já foi configurada." });
  const password = String(req.body.password || "");
  if (password.length < 12) return res.status(400).json({ error: "Crie uma senha com pelo menos 12 caracteres." });
  if (password.length > 200) return res.status(400).json({ error: "A senha é muito longa." });
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  const temp = `${ADMIN_FILE}.tmp`;
  fs.writeFileSync(temp, JSON.stringify({ salt, hash, createdAt: new Date().toISOString() }), { mode: 0o600 });
  fs.renameSync(temp, ADMIN_FILE);
  res.status(201).json({ ok: true });
});

// Painel e API
app.get("/health", (_, res) => res.json({ ok: true, whatsapp: connectionState }));
app.get("/api/status", admin, (_, res) => {
  const db = readDb();
  res.json({
    enabled: db.enabled,
    connection: connectionState,
    contacts: Object.keys(db.conversations).length,
    qrAvailable: Boolean(latestQr),
    aiConfigured: Boolean(openai)
  });
});
app.get("/api/qr", admin, (_, res) => res.json({ qr: latestQr, connection: connectionState }));
app.post("/api/reconnect", admin, async (_, res) => {
  try {
    if (sock) sock.end(undefined);
    isConnecting = false;
    connectionState = "reconnecting";
    connectWhatsApp();
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});
app.get("/api/conversations", admin, (_, res) => {
  const db = readDb();
  const items = Object.entries(db.conversations).map(([phone, c]) => ({
    phone, name: c.name, auto: c.auto, updatedAt: c.updatedAt,
    lastMessage: c.messages.at(-1)?.content || ""
  })).sort((a,b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
  res.json(items);
});
app.get("/api/conversations/:phone", admin, (req, res) => {
  const db = readDb();
  res.json(db.conversations[req.params.phone] || { messages: [] });
});
app.post("/api/control", admin, (req, res) => {
  const db = readDb();
  if (typeof req.body.enabled === "boolean") db.enabled = req.body.enabled;
  if (req.body.phone && typeof req.body.auto === "boolean" && db.conversations[req.body.phone]) {
    db.conversations[req.body.phone].auto = req.body.auto;
  }
  writeDb(db);
  res.json({ ok: true, enabled: db.enabled });
});
app.post("/api/send", admin, async (req, res) => {
  try {
    if (!sock || connectionState !== "connected") return res.status(409).json({ error: "WhatsApp não está conectado." });
    const phone = String(req.body.phone || "").replace(/\D/g, "");
    const text = cleanText(req.body.text);
    if (!phone || !text) return res.status(400).json({ error: "Informe telefone e mensagem." });
    const jid = `${phone}@s.whatsapp.net`;
    await sock.sendMessage(jid, { text });
    const db = readDb();
    appendMessage(db, phone, phone, "assistant", text, { manual: true });
    writeDb(db);
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});
app.post("/api/logout", admin, async (_, res) => {
  try {
    if (sock) await sock.logout();
    sock = null; latestQr = null; connectionState = "logged_out";
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Painel iniciado na porta ${PORT}`);
  connectWhatsApp().catch(err => console.error(err.message));
});
