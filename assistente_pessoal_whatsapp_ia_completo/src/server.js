import "dotenv/config";
import express from "express";
import path from "node:path";
import fs from "node:fs";
import os from "node:os";
import crypto from "node:crypto";
import { spawn } from "node:child_process";
import ffmpegPath from "ffmpeg-static";
import { fileURLToPath } from "node:url";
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

const GEMINI_API_KEY = process.env.GEMINI_API_KEY || "";
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";
const GEMINI_TTS_MODEL = process.env.GEMINI_TTS_MODEL || "gemini-2.5-flash-preview-tts";
const GEMINI_TTS_VOICE = process.env.GEMINI_TTS_VOICE || "Kore";
const AUDIO_REPLY_MODE = process.env.AUDIO_REPLY_MODE || "same";
const WEB_SEARCH_ENABLED = process.env.WEB_SEARCH_ENABLED !== "false";
// Quando ativado, o conteúdo das mensagens nunca é gravado no banco do servidor.
const DELETE_MESSAGE_CONTENT = process.env.DELETE_MESSAGE_CONTENT !== "false";
const logger = P({ level: process.env.LOG_LEVEL || "silent" });

let sock = null;
let latestQr = null;
let connectionState = "starting";
let reconnectTimer = null;
let isConnecting = false;
let reconnectAttempts = 0;
const processing = new Set();

function readDb() {
  try {
    const db = JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
    const normalized = { enabled: true, paused: {}, conversations: {}, processed: [], ...db };
    if (DELETE_MESSAGE_CONTENT) {
      let changed = false;
      for (const conversation of Object.values(normalized.conversations)) {
        if (Array.isArray(conversation.messages) && conversation.messages.length) {
          conversation.messages = [];
          changed = true;
        }
      }
      // Remove também mensagens antigas que tenham sido gravadas por versões anteriores.
      if (changed) fs.writeFileSync(DB_FILE, JSON.stringify(normalized, null, 2), { mode: 0o600 });
    }
    return normalized;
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
async function geminiGenerate(contents, systemInstruction, generationConfig = {}) {
  if (!GEMINI_API_KEY) throw new Error("GEMINI_API_KEY não configurada. Cadastre uma chave do Google AI Studio no Render.");
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(GEMINI_MODEL)}:generateContent?key=${encodeURIComponent(GEMINI_API_KEY)}`;
  const requestBody = {
    systemInstruction: { parts: [{ text: systemInstruction }] },
    contents,
    generationConfig: { temperature: 0.65, maxOutputTokens: 900, ...generationConfig }
  };
  // Google Search grounding: o Gemini decide quando pesquisar na web para responder
  // notícias, acontecimentos recentes e perguntas factuais que exigem atualização.
  if (WEB_SEARCH_ENABLED) requestBody.tools = [{ google_search: {} }];
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(requestBody)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = data?.error?.message || `Erro HTTP ${response.status} na API Gemini.`;
    throw new Error(`Gemini ${response.status}: ${message}`);
  }
  const candidate = data.candidates?.[0];
  const text = (candidate?.content?.parts || []).map(p => p.text || "").join("\n").trim();
  if (!text) throw new Error("A API Gemini não retornou texto. Verifique o limite gratuito ou tente novamente.");
  // Anexa links de fontes retornados pelo grounding para que o usuário possa conferir.
  const chunks = candidate?.groundingMetadata?.groundingChunks || [];
  const sources = [...new Map(chunks.filter(x => x.web?.uri).map(x => [x.web.uri, {
    title: cleanText(x.web.title || x.web.uri).slice(0, 100), uri: x.web.uri
  }])).values()].slice(0, 4);
  const sourceText = sources.length
    ? "\n\nFontes consultadas:\n" + sources.map(x => `• ${x.title}: ${x.uri}`).join("\n")
    : "";
  return cleanText(text + sourceText);
}
async function transcribeAudio(buffer, mimetype = "audio/ogg") {
  const base64 = buffer.toString("base64");
  const result = await geminiGenerate([{ role: "user", parts: [
    { text: "Transcreva integralmente o áudio a seguir no idioma falado. Retorne somente a transcrição, sem comentários." },
    { inlineData: { mimeType: mimetype || "audio/ogg", data: base64 } }
  ] }], "Você é um serviço de transcrição fiel. Não invente palavras.", { temperature: 0.1, maxOutputTokens: 1200 });
  return cleanText(result);
}
async function analyzeImage(buffer, mimetype = "image/jpeg") {
  return geminiGenerate([{ role: "user", parts: [
    { text: "Descreva esta imagem de forma objetiva, incluindo textos visíveis e nomes legíveis quando existirem. Não tente identificar pessoas reais pela aparência." },
    { inlineData: { mimeType: mimetype || "image/jpeg", data: buffer.toString("base64") } }
  ] }], "Você analisa imagens de forma objetiva e cuidadosa.", { temperature: 0.2, maxOutputTokens: 500 });
}
async function createReply(contactName, userText, history) {
  const system = [
    process.env.SYSTEM_PROMPT || "Você é um assistente virtual pessoal, educado e objetivo.",
    `Nome do assistente: ${process.env.ASSISTANT_NAME || "Assistente"}.`,
    `Nome do proprietário: ${process.env.OWNER_NAME || "Proprietário"}.`,
    `Nome ou identificação do contato: ${contactName}.`,
    "Responda em português do Brasil, a menos que a pessoa use outro idioma.",
    "Deixe claro que é um assistente virtual; nunca finja ser o proprietário.",
    "Não invente fatos, opiniões, compromissos, localização ou informações pessoais do proprietário.",
    "Não peça ao proprietário para verificar ou autorizar respostas a perguntas gerais. Responda diretamente com o que souber; quando a pergunta exigir informação atual, pesquise na web usando Google Search e informe fontes e links quando disponíveis.",
    "Pesquise notícias, resultados, acontecimentos, informações públicas, explicações e outros assuntos quando isso ajudar a responder. Diferencie fatos confirmados, informações preliminares e opiniões; se não encontrar confirmação confiável, diga isso claramente.",
    "Quando pedirem fotos ou imagens, pesquise o assunto na web e inclua também um link de busca de imagens do Google para o tema solicitado. Não diga que anexou uma imagem se apenas forneceu um link.",
    "Se perguntarem quem são as pessoas citadas, identifique os nomes que aparecem explicitamente no histórico fornecido. Diferencie nomes mencionados de contatos confirmados; não adivinhe sobrenomes nem identidades.",
    "Se a pessoa pedir para parar as respostas automáticas, respeite imediatamente.",
    "Seja natural, cordial, breve e não envie mensagens em excesso."
  ].join("\n");
  const contents = history.slice(-18).map(m => ({
    role: m.role === "assistant" ? "model" : "user",
    parts: [{ text: String(m.content || "").slice(0, 5000) }]
  }));
  contents.push({ role: "user", parts: [{ text: userText }] });
  return geminiGenerate(contents, system, { temperature: 0.65, maxOutputTokens: 500 });
}
function pcmToWav(pcm, sampleRate = 24000, channels = 1, bitsPerSample = 16) {
  const header = Buffer.alloc(44);
  const byteRate = sampleRate * channels * bitsPerSample / 8;
  const blockAlign = channels * bitsPerSample / 8;
  header.write("RIFF", 0); header.writeUInt32LE(36 + pcm.length, 4); header.write("WAVE", 8);
  header.write("fmt ", 12); header.writeUInt32LE(16, 16); header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22); header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28); header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34); header.write("data", 36); header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}
async function synthesizeSpeech(text) {
  if (!GEMINI_API_KEY) throw new Error("GEMINI_API_KEY não configurada.");
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(GEMINI_TTS_MODEL)}:generateContent?key=${encodeURIComponent(GEMINI_API_KEY)}`;
  const response = await fetch(url, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: `Leia em português brasileiro, com voz natural, clara e cordial. Fale exatamente o texto a seguir, sem acrescentar comentários:\n${String(text).slice(0, 3500)}` }] }],
      generationConfig: {
        responseModalities: ["AUDIO"],
        speechConfig: { languageCode: "pt-BR", voiceConfig: { prebuiltVoiceConfig: { voiceName: GEMINI_TTS_VOICE } } }
      }
    })
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data?.error?.message || `Erro TTS HTTP ${response.status}`);
  const part = data.candidates?.[0]?.content?.parts?.find(p => p.inlineData?.data);
  if (!part) throw new Error("Gemini TTS não retornou áudio.");
  const raw = Buffer.from(part.inlineData.data, "base64");
  const mime = String(part.inlineData.mimeType || "audio/pcm").toLowerCase();
  // O endpoint Gemini TTS normalmente retorna PCM mono 24 kHz. Se já vier WAV, preserva.
  return mime.includes("wav") ? raw : pcmToWav(raw, 24000, 1, 16);
}
async function wavToOggOpus(wavBuffer) {
  if (!ffmpegPath) throw new Error("FFmpeg não está disponível no servidor.");
  return await new Promise((resolve, reject) => {
    const child = spawn(ffmpegPath, ["-hide_banner", "-loglevel", "error", "-i", "pipe:0", "-c:a", "libopus", "-b:a", "32k", "-vbr", "on", "-f", "ogg", "pipe:1"]);
    const chunks = []; let stderr = "";
    child.stdout.on("data", chunk => chunks.push(chunk));
    child.stderr.on("data", chunk => { stderr += chunk.toString(); });
    child.on("error", reject);
    child.on("close", code => code === 0 && chunks.length ? resolve(Buffer.concat(chunks)) : reject(new Error(stderr || `FFmpeg terminou com código ${code}`)));
    child.stdin.on("error", reject);
    child.stdin.end(wavBuffer);
  });
}
async function sendReply(jid, text, incomingKind = "text") {
  const mode = String(AUDIO_REPLY_MODE).toLowerCase();
  // "same": responde no mesmo formato recebido: texto->texto, áudio->áudio.
  const sendVoice = mode === "voice" || mode === "both" || (mode === "same" && incomingKind === "audio");
  if (sendVoice) {
    try {
      const wav = await synthesizeSpeech(text);
      const ogg = await wavToOggOpus(wav);
      await sock.sendMessage(jid, { audio: ogg, mimetype: "audio/ogg; codecs=opus", ptt: true });
      if (mode === "voice" || mode === "same") return;
    } catch (error) {
      console.error("Falha na geração/envio de áudio; enviando texto como alternativa:", error.message);
    }
  }
  await sock.sendMessage(jid, { text });
}
function appendMessage(db, phone, name, role, content, extra = {}) {
  const c = db.conversations[phone] || { name, messages: [], auto: true, updatedAt: null };
  c.name = name || c.name || phone;
  const now = new Date().toISOString();
  if (DELETE_MESSAGE_CONTENT) {
    // Guarda apenas metadados mínimos; nunca persiste texto, transcrição ou descrição de mídia.
    c.messages = [];
    c.messageCount = (c.messageCount || 0) + 1;
    c.lastMessageRole = role;
    c.lastMessageAt = now;
  } else {
    c.messages.push({ role, content, at: now, ...extra });
    c.messages = c.messages.slice(-300);
  }
  c.updatedAt = now;
  db.conversations[phone] = c;
  return c;
}
function stopRequested(text) {
  return /^(parar|pare|pausa|não responda|nao responda|desativar bot|parar bot|stop)$/i.test(text.trim());
}
async function processIncoming(msg) {
  if (!msg?.message || msg.key?.remoteJid?.endsWith("@g.us") || msg.key?.remoteJid?.endsWith("@broadcast")) return;
  if (msg.key?.fromMe) {
    const ownJid = msg.key.remoteJid;
    const ownPhone = jidToPhone(ownJid);
    if (!ownPhone || !msg.key.id) return;
    const ownDb = readDb();
    if (ownDb.processed.includes(`out:${msg.key.id}`)) return;
    ownDb.processed.push(`out:${msg.key.id}`);
    ownDb.processed = ownDb.processed.slice(-1000);
    const ownText = cleanText(getText(msg)) || (getKind(msg) === "audio" ? "[Áudio enviado por mim]" : "[Mensagem enviada por mim]");
    appendMessage(ownDb, ownPhone, msg.pushName || ownPhone, "assistant", ownText, { manual: true, outgoing: true, kind: getKind(msg) });
    writeDb(ownDb);
    return;
  }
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
    let reply = await createReply(name, text, history);
    // Para pedidos explícitos de fotos/imagens, entrega um atalho direto para resultados visuais.
    if (/\b(foto|fotos|imagem|imagens|figura|figuras)\b/i.test(text)) {
      const query = text.replace(/\b(me envie|manda|mandar|quero|procure|pesquise|buscar|mostre|mostrar|imagens?|fotos?)\b/gi, " ").replace(/\s+/g, " ").trim() || text;
      const imageUrl = `https://www.google.com/search?tbm=isch&q=${encodeURIComponent(query)}`;
      if (!reply.includes(imageUrl)) reply += `\n\n🖼️ Ver imagens: ${imageUrl}`;
    }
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
        reconnectAttempts = 0;
        console.log("WhatsApp conectado. Sessão autenticada carregada do armazenamento persistente.");
      }
      if (connection === "close") {
        const statusCode = new Boom(lastDisconnect?.error)?.output?.statusCode;
        const loggedOut = statusCode === DisconnectReason.loggedOut;
        connectionState = loggedOut ? "logged_out" : "disconnected";
        latestQr = null;
        if (!loggedOut) {
          // Reconexão automática com espera progressiva; a sessão é reutilizada do disco.
          clearTimeout(reconnectTimer);
          reconnectAttempts += 1;
          const delay = Math.min(5000 * (2 ** Math.min(reconnectAttempts - 1, 4)), 60000);
          console.log(`WhatsApp desconectado. Nova tentativa em ${Math.round(delay / 1000)}s (tentativa ${reconnectAttempts}).`);
          reconnectTimer = setTimeout(() => {
            isConnecting = false;
            connectWhatsApp().catch(err => console.error("Reconexão falhou:", err.message));
          }, delay);
        } else {
          console.error("A sessão foi encerrada pelo WhatsApp (loggedOut). É necessário escanear um novo QR Code.");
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
    reconnectAttempts += 1;
    const delay = Math.min(5000 * (2 ** Math.min(reconnectAttempts - 1, 4)), 60000);
    reconnectTimer = setTimeout(() => {
      isConnecting = false;
      connectWhatsApp().catch(() => {});
    }, delay);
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
    aiConfigured: Boolean(GEMINI_API_KEY),
    aiProvider: "Google Gemini",
    aiModel: GEMINI_MODEL,
    audioReplyMode: AUDIO_REPLY_MODE,
    ttsModel: GEMINI_TTS_MODEL,
    messageContentDeletion: DELETE_MESSAGE_CONTENT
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
    lastMessage: DELETE_MESSAGE_CONTENT ? "" : (c.messages.at(-1)?.content || ""),
    messageCount: c.messageCount || c.messages.length || 0,
    lastMessageAt: c.lastMessageAt || c.updatedAt
  })).sort((a,b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
  res.json(items);
});
app.get("/api/conversations/:phone", admin, (req, res) => {
  const db = readDb();
  const conversation = db.conversations[req.params.phone] || { messages: [] };
  if (DELETE_MESSAGE_CONTENT) return res.json({ ...conversation, messages: [], privacyMode: true });
  res.json(conversation);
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
