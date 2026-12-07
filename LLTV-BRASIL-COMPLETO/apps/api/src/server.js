import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { z } from 'zod';
import { db } from './db.js';
import { hashPassword, verifyPassword, signToken, requireAuth, requireRole } from './auth.js';
import { createParticipantToken } from './livekit.js';
import { startHlsJob, startPlaylistHlsJob, stopHlsJob, listBroadcastProcesses, validateInputUrl } from './broadcast.js';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Reconcilia processos que estavam ativos quando a API foi encerrada/reiniciada.
db.prepare("UPDATE broadcast_jobs SET status='interrupted' WHERE status IN ('starting','running')").run();
db.prepare("UPDATE schedule_runs SET status='interrupted',ended_at=? WHERE status IN ('starting','running')").run(new Date().toISOString());
db.prepare('UPDATE schedule_blocks SET last_started_date=NULL WHERE enabled=1').run();

const app = express();
// A API e a interface web são servidas pelo mesmo serviço no Render.
// Caminho calculado a partir deste arquivo, sem depender do diretório de execução.
const webRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../web');
app.use(helmet());
app.use(cors({ origin: process.env.WEB_ORIGIN?.split(',') || 'http://localhost:5173' }));
app.use(express.json({ limit: '1mb' }));
app.use(express.static(webRoot, { index: false, fallthrough: true }));
app.get('/', (_req, res) => res.sendFile(path.join(webRoot, 'index.html')));

const loginSchema = z.object({ email: z.string().email(), password: z.string().min(1) });
const matchSchema = z.object({
  title: z.string().min(3).max(160),
  competition: z.string().max(160).optional().nullable(),
  home_team: z.string().min(1).max(100),
  away_team: z.string().min(1).max(100),
  kickoff_at: z.string().optional().nullable(),
  venue: z.string().max(200).optional().nullable()
});

app.get('/api/health', (_req, res) => res.json({ status: 'ok', service: 'lltv-api', time: new Date().toISOString() }));

// O cadastro inicial só é permitido enquanto a tabela de usuários estiver vazia.
const initialAdminSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(254),
  password: z.string().min(12).max(128)
});
app.get('/api/setup/status', (_req, res) => {
  const count = db.prepare('SELECT COUNT(*) AS total FROM users').get().total;
  res.json({ setupRequired: count === 0 });
});
app.post('/api/setup/initial-admin', async (req, res) => {
  const parsed = initialAdminSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Informe nome, e-mail válido e senha com pelo menos 12 caracteres.' });
  const createInitialAdmin = db.transaction((data) => {
    const count = db.prepare('SELECT COUNT(*) AS total FROM users').get().total;
    if (count !== 0) return null;
    const result = db.prepare(`INSERT INTO users(name,email,password_hash,role,tenant_id,active)
      VALUES(?,?,?,'admin','lltv',1)`).run(data.name, data.email, data.passwordHash);
    return db.prepare('SELECT id,name,email,role,tenant_id FROM users WHERE id=?').get(Number(result.lastInsertRowid));
  });
  try {
    const email = parsed.data.email.toLowerCase();
    const passwordHash = await hashPassword(parsed.data.password);
    const user = createInitialAdmin({ name: parsed.data.name, email, passwordHash });
    if (!user) return res.status(409).json({ error: 'O cadastro inicial já foi concluído. Entre com sua conta administrativa.' });
    const token = signToken(user);
    db.prepare('INSERT INTO audit_log(user_id,action,entity,entity_id) VALUES(?,?,?,?)')
      .run(user.id, 'setup.initial_admin_created', 'user', String(user.id));
    return res.status(201).json({ token, user: { id: user.id, name: user.name, email: user.email, role: user.role } });
  } catch (error) {
    console.error('Falha no cadastro inicial:', error);
    return res.status(500).json({ error: 'Não foi possível concluir o cadastro inicial.' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Dados inválidos.' });
  const user = db.prepare('SELECT * FROM users WHERE email = ? AND active = 1').get(parsed.data.email.toLowerCase());
  if (!user || !(await verifyPassword(parsed.data.password, user.password_hash)))
    return res.status(401).json({ error: 'E-mail ou senha inválidos.' });
  const token = signToken(user);
  res.json({ token, user: { id: user.id, name: user.name, email: user.email, role: user.role } });
});

app.get('/api/auth/me', requireAuth, (req, res) => {
  const user = db.prepare('SELECT id,name,email,role FROM users WHERE id = ? AND active = 1').get(req.auth.sub);
  if (!user) return res.status(404).json({ error: 'Usuário não encontrado.' });
  res.json({ user });
});

app.get('/api/matches', requireAuth, (req, res) => {
  const rows = db.prepare(`
    SELECT m.*, n.name AS narrator_name, c.name AS commentator_name
    FROM matches m
    LEFT JOIN users n ON n.id=m.narrator_id
    LEFT JOIN users c ON c.id=m.commentator_id
    WHERE m.tenant_id=? ORDER BY m.created_at DESC
  `).all(req.auth.tenantId);
  res.json({ matches: rows });
});

app.post('/api/matches', requireAuth, requireRole('admin','producer'), (req, res) => {
  const parsed = matchSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Dados da partida inválidos.', details: parsed.error.flatten() });
  const d = parsed.data;
  const result = db.prepare(`INSERT INTO matches
    (title,competition,home_team,away_team,kickoff_at,venue,created_by,tenant_id)
    VALUES (@title,@competition,@home_team,@away_team,@kickoff_at,@venue,@created_by,@tenant_id)`)
    .run({ ...d, created_by: req.auth.sub, tenant_id: req.auth.tenantId });
  db.prepare('INSERT INTO audit_log(user_id,action,entity,entity_id) VALUES(?,?,?,?)')
    .run(req.auth.sub,'match.created','match',String(result.lastInsertRowid));
  res.status(201).json({ id: result.lastInsertRowid, message: 'Partida cadastrada.' });
});

app.get('/api/modules', requireAuth, (_req, res) => {
  res.json({ modules: [
    'admin','users','matches','competitions','remote-studio','video-return','webrtc-audio',
    'audio-mixer','audio-bridge','obs-integration','broadcast-engine','hls-player',
    'playlists','epg','advertising','recordings','storage','backups','monitoring','reports',
    'multi-tenant','white-label','audit','security'
  ]});
});


const playlistSchema = z.object({
  name: z.string().min(2).max(120),
  description: z.string().max(500).optional().nullable(),
  items: z.array(z.object({
    title: z.string().min(1).max(160),
    source: z.string().min(1).max(1000),
    kind: z.enum(['video','live','advertisement']).default('video'),
    duration_seconds: z.number().int().positive().optional()
  })).default([])
});
const adSchema = z.object({
  name: z.string().min(2).max(120),
  media_url: z.string().url().optional().nullable(),
  duration_seconds: z.number().int().min(1).max(3600).default(30),
  start_at: z.string().optional().nullable(),
  end_at: z.string().optional().nullable()
});

app.get('/api/dashboard/summary', requireAuth, (req, res) => {
  const tenant = req.auth.tenantId;
  const matches = db.prepare('SELECT COUNT(*) AS n FROM matches WHERE tenant_id=?').get(tenant).n;
  const playlists = db.prepare('SELECT COUNT(*) AS n FROM playlists WHERE tenant_id=?').get(tenant).n;
  const ads = db.prepare('SELECT COUNT(*) AS n FROM advertisements WHERE tenant_id=? AND active=1').get(tenant).n;
  const rooms = db.prepare("SELECT COUNT(*) AS n FROM rooms r JOIN matches m ON m.id=r.match_id WHERE m.tenant_id=? AND r.status IN ('created','live')").get(tenant).n;
  res.json({ matches, playlists, activeAdvertisements: ads, activeRooms: rooms });
});

app.post('/api/matches/:id/room', requireAuth, requireRole('admin','producer'), (req, res) => {
  const match = db.prepare('SELECT id,title FROM matches WHERE id=? AND tenant_id=?').get(Number(req.params.id), req.auth.tenantId);
  if (!match) return res.status(404).json({ error: 'Partida não encontrada.' });
  const roomCode = `LLTV-${Math.random().toString(36).slice(2,8).toUpperCase()}`;
  const result = db.prepare('INSERT INTO rooms(match_id,room_code,livekit_room) VALUES(?,?,?)')
    .run(match.id, roomCode, `lltv-match-${match.id}-${Date.now()}`);
  res.status(201).json({ id: result.lastInsertRowid, roomCode, message: 'Sala criada. Configure o servidor de mídia para habilitar áudio/vídeo em tempo real.' });
});

app.get('/api/rooms', requireAuth, (req, res) => {
  const rows = db.prepare(`SELECT r.*,m.title AS match_title FROM rooms r
    JOIN matches m ON m.id=r.match_id WHERE m.tenant_id=? ORDER BY r.created_at DESC`).all(req.auth.tenantId);
  res.json({ rooms: rows });
});

app.get('/api/playlists', requireAuth, (req, res) => {
  const rows = db.prepare('SELECT * FROM playlists WHERE tenant_id=? ORDER BY created_at DESC').all(req.auth.tenantId)
    .map(row => ({ ...row, items: JSON.parse(row.items_json) }));
  res.json({ playlists: rows });
});
app.post('/api/playlists', requireAuth, requireRole('admin','producer'), (req, res) => {
  const parsed = playlistSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Playlist inválida.', details: parsed.error.flatten() });
  const d = parsed.data;
  const result = db.prepare('INSERT INTO playlists(name,description,items_json,tenant_id) VALUES(?,?,?,?)')
    .run(d.name,d.description || null,JSON.stringify(d.items),req.auth.tenantId);
  res.status(201).json({ id: result.lastInsertRowid, message: 'Playlist cadastrada.' });
});
app.delete('/api/playlists/:id', requireAuth, requireRole('admin','producer'), (req, res) => {
  const result = db.prepare('DELETE FROM playlists WHERE id=? AND tenant_id=?').run(Number(req.params.id),req.auth.tenantId);
  res.json({ deleted: result.changes === 1 });
});
app.post('/api/playlists/:id/items', requireAuth, requireRole('admin','producer'), (req,res) => {
  const playlist = db.prepare('SELECT * FROM playlists WHERE id=? AND tenant_id=?').get(Number(req.params.id),req.auth.tenantId);
  if (!playlist) return res.status(404).json({ error: 'Playlist não encontrada.' });
  const itemSchema = z.object({ title:z.string().min(1).max(160), source:z.string().url().max(1000), kind:z.enum(['video','live','advertisement']).default('video'), duration_seconds:z.number().int().positive().optional() });
  const parsed = itemSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error:'Item inválido.',details:parsed.error.flatten() });
  const items = JSON.parse(playlist.items_json || '[]'); items.push(parsed.data);
  db.prepare('UPDATE playlists SET items_json=? WHERE id=? AND tenant_id=?').run(JSON.stringify(items),playlist.id,req.auth.tenantId);
  res.status(201).json({ items });
});
app.delete('/api/playlists/:id/items/:index', requireAuth, requireRole('admin','producer'), (req,res) => {
  const playlist = db.prepare('SELECT * FROM playlists WHERE id=? AND tenant_id=?').get(Number(req.params.id),req.auth.tenantId);
  if (!playlist) return res.status(404).json({ error:'Playlist não encontrada.' });
  const items = JSON.parse(playlist.items_json || '[]'); const index=Number(req.params.index);
  if (!Number.isInteger(index) || index<0 || index>=items.length) return res.status(404).json({ error:'Item não encontrado.' });
  items.splice(index,1); db.prepare('UPDATE playlists SET items_json=? WHERE id=?').run(JSON.stringify(items),playlist.id);
  res.json({ items });
});

app.get('/api/advertisements', requireAuth, (req, res) => {
  res.json({ advertisements: db.prepare('SELECT * FROM advertisements WHERE tenant_id=? ORDER BY created_at DESC').all(req.auth.tenantId) });
});
app.post('/api/advertisements', requireAuth, requireRole('admin','producer'), (req, res) => {
  const parsed = adSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Anúncio inválido.', details: parsed.error.flatten() });
  const d = parsed.data;
  const result = db.prepare(`INSERT INTO advertisements(name,media_url,duration_seconds,start_at,end_at,tenant_id)
    VALUES(?,?,?,?,?,?)`).run(d.name,d.media_url || null,d.duration_seconds,d.start_at || null,d.end_at || null,req.auth.tenantId);
  res.status(201).json({ id: result.lastInsertRowid, message: 'Anúncio cadastrado.' });
});
app.patch('/api/advertisements/:id/active', requireAuth, requireRole('admin','producer'), (req, res) => {
  const active = req.body?.active ? 1 : 0;
  const result = db.prepare('UPDATE advertisements SET active=? WHERE id=? AND tenant_id=?')
    .run(active,Number(req.params.id),req.auth.tenantId);
  res.json({ updated: result.changes === 1, active: Boolean(active) });
});

const roomTokenSchema = z.object({
  role: z.enum(['producer','narrator','commentator','viewer']),
  displayName: z.string().min(2).max(80)
});

app.post('/api/rooms/:id/token', requireAuth, async (req, res) => {
  try {
    const parsed = roomTokenSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Perfil ou nome inválido.' });
    const room = db.prepare(`SELECT r.*,m.tenant_id,m.narrator_id,m.commentator_id FROM rooms r JOIN matches m ON m.id=r.match_id
      WHERE r.id=? AND m.tenant_id=?`).get(Number(req.params.id), req.auth.tenantId);
    if (!room) return res.status(404).json({ error: 'Sala não encontrada.' });
    const elevated = ['admin','producer'].includes(req.auth.role);
    const assignedNarrator = parsed.data.role === 'narrator' && room.narrator_id === req.auth.sub;
    const assignedCommentator = parsed.data.role === 'commentator' && room.commentator_id === req.auth.sub;
    if (parsed.data.role !== 'viewer' && !elevated && !assignedNarrator && !assignedCommentator)
      return res.status(403).json({ error: 'Seu usuário não está autorizado a publicar com este perfil nesta sala.' });
    const identity = `u${req.auth.sub}-${parsed.data.role}-${Date.now()}`;
    const jwt = await createParticipantToken({
      room: room.livekit_room, identity, name: parsed.data.displayName, role: parsed.data.role
    });
    res.json({ token: jwt, serverUrl: process.env.LIVEKIT_URL, roomName: room.livekit_room,
      identity, role: parsed.data.role });
  } catch (e) { res.status(503).json({ error: e.message }); }
});

const broadcastSchema = z.object({
  name: z.string().min(2).max(120),
  input_url: z.string().min(8).max(2000)
});
app.get('/api/broadcast/jobs', requireAuth, (req,res) => {
  const jobs = db.prepare('SELECT * FROM broadcast_jobs WHERE tenant_id=? ORDER BY id DESC').all(req.auth.tenantId);
  res.json({ jobs, running: listBroadcastProcesses() });
});
app.post('/api/broadcast/jobs', requireAuth, requireRole('admin','producer'), async (req,res) => {
  const parsed = broadcastSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Dados da transmissão inválidos.' });
  try {
    await validateInputUrl(parsed.data.input_url);
    const result = db.prepare(`INSERT INTO broadcast_jobs(name,input_url,output_path,status,tenant_id)
      VALUES(?,?,?,'starting',?)`).run(parsed.data.name, parsed.data.input_url, 'managed-hls', req.auth.tenantId);
    const jobId = Number(result.lastInsertRowid);
    const started = await startHlsJob({ id: jobId, inputUrl: parsed.data.input_url, tenantId: req.auth.tenantId, restart: true,
      onExit: event => { if (event.type === 'exhausted' || event.type === 'exit') db.prepare("UPDATE broadcast_jobs SET status='failed' WHERE id=?").run(jobId); } });
    db.prepare("UPDATE broadcast_jobs SET status='running',process_id=? WHERE id=? AND tenant_id=?")
      .run(started.pid, jobId, req.auth.tenantId);
    res.status(201).json({ id: jobId, ...started, status: 'running' });
  } catch(e) {
    res.status(503).json({ error: `Não foi possível iniciar o FFmpeg: ${e.message}` });
  }
});
app.post('/api/broadcast/jobs/:id/stop', requireAuth, requireRole('admin','producer'), (req,res) => {
  const job = db.prepare('SELECT id FROM broadcast_jobs WHERE id=? AND tenant_id=?').get(Number(req.params.id),req.auth.tenantId);
  if (!job) return res.status(404).json({ error: 'Transmissão não encontrada.' });
  const stopped = stopHlsJob(job.id);
  db.prepare("UPDATE broadcast_jobs SET status='stopped' WHERE id=? AND tenant_id=?").run(job.id,req.auth.tenantId);
  res.json({ stopped });
});
app.get('/media/hls/*', (req,res) => {
  const relative = req.params[0] || '';
  const base = path.resolve(process.env.MEDIA_STORAGE || './storage','hls');
  const target = path.resolve(base,relative);
  if (!target.startsWith(base + path.sep)) return res.sendStatus(403);
  if (!fs.existsSync(target) || !fs.statSync(target).isFile()) return res.sendStatus(404);
  res.setHeader('Access-Control-Allow-Origin','*');
  res.setHeader('Cache-Control', target.endsWith('.m3u8') ? 'no-cache' : 'public, max-age=30');
  res.type(target.endsWith('.m3u8') ? 'application/vnd.apple.mpegurl' : 'video/mp2t');
  res.sendFile(target);
});



const scheduleSchema = z.object({
  name: z.string().min(2).max(120),
  playlist_id: z.number().int().positive(),
  start_at: z.string().datetime({ offset: true }),
  end_at: z.string().datetime({ offset: true }).optional().nullable(),
  repeat_daily: z.boolean().default(false),
  ad_break_interval_minutes: z.number().int().min(0).max(1440).default(0),
  enabled: z.boolean().default(true)
});
app.get('/api/schedules', requireAuth, (req,res) => {
  const schedules = db.prepare(`SELECT s.*,p.name AS playlist_name FROM schedule_blocks s
    JOIN playlists p ON p.id=s.playlist_id WHERE s.tenant_id=? ORDER BY s.start_at`).all(req.auth.tenantId);
  res.json({ schedules });
});
app.get('/api/schedules/runs', requireAuth, (req,res) => {
  const runs = db.prepare(`SELECT sr.*,s.name AS schedule_name,bj.status AS broadcast_status FROM schedule_runs sr
    JOIN schedule_blocks s ON s.id=sr.schedule_id JOIN broadcast_jobs bj ON bj.id=sr.broadcast_job_id
    WHERE s.tenant_id=? ORDER BY sr.id DESC LIMIT 100`).all(req.auth.tenantId);
  res.json({ runs });
});
app.post('/api/schedules', requireAuth, requireRole('admin','producer'), (req,res) => {
  const parsed = scheduleSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Programação inválida.', details: parsed.error.flatten() });
  const d = parsed.data;
  const playlist = db.prepare('SELECT id FROM playlists WHERE id=? AND tenant_id=?').get(d.playlist_id,req.auth.tenantId);
  if (!playlist) return res.status(404).json({ error: 'Playlist não encontrada neste canal.' });
  if (d.end_at && Date.parse(d.end_at) <= Date.parse(d.start_at)) return res.status(400).json({ error: 'O término precisa ser posterior ao início.' });
  if (d.repeat_daily && d.end_at) return res.status(400).json({ error: 'Para repetição diária, deixe o término vazio; desative a programação quando desejar encerrá-la.' });
  const result = db.prepare(`INSERT INTO schedule_blocks(name,playlist_id,start_at,end_at,repeat_daily,ad_break_interval_minutes,enabled,tenant_id)
    VALUES(?,?,?,?,?,?,?,?)`).run(d.name,d.playlist_id,d.start_at,d.end_at || null,d.repeat_daily?1:0,d.ad_break_interval_minutes,d.enabled?1:0,req.auth.tenantId);
  res.status(201).json({ id: result.lastInsertRowid, message: 'Programação cadastrada.' });
});
app.patch('/api/schedules/:id/enabled', requireAuth, requireRole('admin','producer'), (req,res) => {
  const enabled = req.body?.enabled ? 1 : 0;
  const result = db.prepare('UPDATE schedule_blocks SET enabled=? WHERE id=? AND tenant_id=?').run(enabled,Number(req.params.id),req.auth.tenantId);
  res.json({ updated: result.changes === 1, enabled: Boolean(enabled) });
});
app.delete('/api/schedules/:id', requireAuth, requireRole('admin','producer'), (req,res) => {
  const result = db.prepare('DELETE FROM schedule_blocks WHERE id=? AND tenant_id=?').run(Number(req.params.id),req.auth.tenantId);
  res.json({ deleted: result.changes === 1 });
});

// Scheduler persistente: consulta a grade no banco e inicia a programação devida.
const schedulerTick = async () => {
  const now = new Date();
  const nowIso = now.toISOString();
  const today = now.toISOString().slice(0,10);
  const schedules = db.prepare(`SELECT s.*,p.items_json FROM schedule_blocks s JOIN playlists p ON p.id=s.playlist_id
    WHERE s.enabled=1`).all();
  for (const schedule of schedules) {
    try {
      const activeRun = db.prepare(`SELECT sr.id AS run_id,sr.broadcast_job_id,bj.status FROM schedule_runs sr
        JOIN broadcast_jobs bj ON bj.id=sr.broadcast_job_id WHERE sr.schedule_id=? AND sr.status='running'
        ORDER BY sr.id DESC LIMIT 1`).get(schedule.id);
      if (activeRun && schedule.end_at && nowIso >= schedule.end_at) {
        stopHlsJob(activeRun.broadcast_job_id);
        db.prepare("UPDATE broadcast_jobs SET status='stopped' WHERE id=?").run(activeRun.broadcast_job_id);
        db.prepare("UPDATE schedule_runs SET status='stopped',ended_at=? WHERE id=?").run(nowIso,activeRun.run_id);
        continue;
      }
      const start = new Date(schedule.start_at);
      const startDue = schedule.repeat_daily
        ? now.getUTCHours()*60+now.getUTCMinutes() >= start.getUTCHours()*60+start.getUTCMinutes()
        : nowIso >= schedule.start_at;
      const runDate = schedule.repeat_daily ? today : schedule.start_at.slice(0,10);
      if (!startDue || (!schedule.repeat_daily && today !== runDate) || schedule.last_started_date === runDate) continue;
      const existing = db.prepare("SELECT id FROM schedule_runs WHERE schedule_id=? AND run_date=? AND status IN ('starting','running')").get(schedule.id,runDate);
      if (existing) continue;
      const items = JSON.parse(schedule.items_json || '[]');
      const ads = db.prepare(`SELECT * FROM advertisements WHERE tenant_id=? AND active=1
        AND (start_at IS NULL OR start_at<=?) AND (end_at IS NULL OR end_at>=?) ORDER BY id`).all(schedule.tenant_id,nowIso,nowIso);
      const job = db.prepare(`INSERT INTO broadcast_jobs(name,input_url,output_path,status,tenant_id)
        VALUES(?,?,?,'starting',?)`).run(`Grade: ${schedule.name}`, 'playlist://'+schedule.id, 'managed-hls', schedule.tenant_id);
      const jobId = Number(job.lastInsertRowid);
      const run = db.prepare(`INSERT INTO schedule_runs(schedule_id,broadcast_job_id,run_date,status,started_at)
        VALUES(?,?,?,'starting',?)`).run(schedule.id,jobId,runDate,nowIso);
      db.prepare('UPDATE schedule_blocks SET last_started_date=? WHERE id=?').run(runDate,schedule.id);
      try {
        const started = await startPlaylistHlsJob({ id: jobId, playlist: items, advertisements: ads,
          adBreakIntervalMinutes: schedule.ad_break_interval_minutes, tenantId: schedule.tenant_id,
          onExit: event => {
            if (event.type === 'restarted' && event.pid) db.prepare('UPDATE broadcast_jobs SET process_id=? WHERE id=?').run(event.pid,jobId);
            if (event.type === 'exit' || event.type === 'exhausted') {
              db.prepare("UPDATE broadcast_jobs SET status='failed' WHERE id=?").run(jobId);
              db.prepare("UPDATE schedule_runs SET status='failed',ended_at=?,error=? WHERE id=?")
                .run(new Date().toISOString(),event.error || `FFmpeg encerrou (${event.code ?? 'sem código'}).`,Number(run.lastInsertRowid));
            }
          }});
        db.prepare("UPDATE broadcast_jobs SET status='running',process_id=? WHERE id=?").run(started.pid,jobId);
        db.prepare("UPDATE schedule_runs SET status='running' WHERE id=?").run(Number(run.lastInsertRowid));
      } catch (error) {
        db.prepare("UPDATE broadcast_jobs SET status='failed' WHERE id=?").run(jobId);
        db.prepare("UPDATE schedule_runs SET status='failed',ended_at=?,error=? WHERE id=?")
          .run(new Date().toISOString(),error.message,Number(run.lastInsertRowid));
      }
    } catch (error) { console.error('Erro no agendador LLTV:', error.message); }
  }
};
setInterval(() => { schedulerTick().catch(error => console.error('Scheduler:',error)); }, 5000).unref?.();

// Garante respostas JSON para rotas /api inexistentes, em vez da página HTML padrão do Express.
app.use('/api', (req, res) => {
  res.status(404).json({ error: `Rota da API não encontrada: ${req.method} ${req.originalUrl}` });
});

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: 'Erro interno.' });
});

const port = Number(process.env.PORT || 3000);
app.listen(port, () => console.log(`LLTV API executando na porta ${port}`));
