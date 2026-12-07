import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import dns from 'node:dns/promises';

const processes = new Map();
const restartPolicies = new Map();
const storageRoot = path.resolve(process.env.MEDIA_STORAGE || './storage');
const ffmpegPath = process.env.FFMPEG_PATH || 'ffmpeg';

function isPrivateAddress(address='') {
  return address === '::1' || address.startsWith('127.') || address.startsWith('10.') ||
    address.startsWith('192.168.') || address.startsWith('169.254.') ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(address) || address.startsWith('fc') ||
    address.startsWith('fd') || address.startsWith('fe80:');
}

export async function validateInputUrl(raw) {
  let url;
  try { url = new URL(raw); } catch { throw new Error('URL de entrada inválida.'); }
  if (!['http:', 'https:', 'rtmp:', 'rtmps:', 'srt:'].includes(url.protocol))
    throw new Error('Protocolo não permitido. Use HTTP(S), RTMP(S) ou SRT.');
  if (url.username || url.password) throw new Error('Não inclua credenciais diretamente na URL.');
  if (['http:', 'https:'].includes(url.protocol)) {
    const host = url.hostname.toLowerCase();
    if (host === 'localhost' || host.endsWith('.local')) throw new Error('Destino local não permitido.');
    try {
      const records = await dns.lookup(host, { all: true });
      if (records.some(r => isPrivateAddress(r.address))) throw new Error('Endereço privado/local não permitido.');
    } catch (e) {
      if (e.message.includes('privado')) throw e;
      if (e.code) throw new Error('Não foi possível resolver o host da origem.');
    }
  }
  return url.toString();
}

export function listBroadcastProcesses() {
  return [...processes.entries()].map(([id, p]) => ({ id, pid: p.child.pid || null, startedAt: p.startedAt }));
}

export async function startHlsJob({ id, inputUrl, tenantId, restart = false, onExit = null }) {
  if (processes.has(String(id))) throw new Error('Esta transmissão já está em execução neste servidor.');
  const safeInput = await validateInputUrl(inputUrl);
  const outputDir = path.join(storageRoot, 'hls', `tenant-${String(tenantId).replace(/[^a-zA-Z0-9_-]/g,'_')}`, `job-${id}`);
  fs.mkdirSync(outputDir, { recursive: true });
  const playlist = path.join(outputDir, 'index.m3u8');
  const segmentPattern = path.join(outputDir, 'segment-%06d.ts');
  const args = [
    '-hide_banner','-nostdin','-y','-i',safeInput,
    '-map','0:v:0?','-map','0:a:0?','-c:v','libx264','-preset',process.env.FFMPEG_PRESET || 'veryfast',
    '-tune','zerolatency','-c:a','aac','-b:a','128k','-f','hls',
    '-hls_time','4','-hls_list_size','8','-hls_flags','delete_segments+append_list+independent_segments',
    '-hls_segment_filename',segmentPattern,playlist
  ];
  const child = spawn(ffmpegPath, args, { stdio: ['ignore','ignore','pipe'], windowsHide: true });
  const record = { child, startedAt: new Date().toISOString(), lastError: '' };
  child.stderr.on('data', chunk => { record.lastError = String(chunk).slice(-2000); });
  await new Promise((resolve, reject) => {
    child.once('spawn', resolve);
    child.once('error', err => reject(new Error(`Falha ao executar FFmpeg (${ffmpegPath}): ${err.message}`)));
  });
  child.on('exit', (code, signal) => {
    processes.delete(String(id));
    record.exitCode = code;
    record.signal = signal;
    if (record.stopping) return;
    if (restart && restartPolicies.has(String(id))) {
      const policy = restartPolicies.get(String(id));
      if (!policy.stopping && policy.attempts < policy.maxAttempts) {
        policy.attempts += 1;
        const delay = Math.min(30000, 1000 * (2 ** (policy.attempts - 1)));
        policy.timer = setTimeout(async () => {
          try {
            const restarted = await startHlsJob({ id, inputUrl, tenantId, restart: true, onExit });
            onExit?.({ type: 'restarted', ...restarted, attempt: policy.attempts });
          } catch (error) {
            onExit?.({ type: 'restart-error', error: error.message, attempt: policy.attempts });
          }
        }, delay);
        policy.timer.unref?.();
      } else {
        restartPolicies.delete(String(id));
        onExit?.({ type: 'exhausted', code, signal });
      }
    } else {
      onExit?.({ type: 'exit', code, signal });
    }
  });
  child.on('error', err => { record.lastError = err.message; processes.delete(String(id)); });
  processes.set(String(id), record);
  if (restart && !restartPolicies.has(String(id))) restartPolicies.set(String(id), { attempts: 0, maxAttempts: 20, stopping: false });
  return { pid: child.pid || null, playlist: `/media/hls/tenant-${String(tenantId).replace(/[^a-zA-Z0-9_-]/g,'_')}/job-${id}/index.m3u8` };
}

export function stopHlsJob(id) {
  const policy = restartPolicies.get(String(id));
  if (policy) { policy.stopping = true; clearTimeout(policy.timer); restartPolicies.delete(String(id)); }
  const record = processes.get(String(id));
  if (!record) return false;
  record.stopping = true;
  record.child.kill('SIGTERM');
  const timer = setTimeout(() => {
    if (record.child.exitCode === null) record.child.kill('SIGKILL');
  }, 5000);
  timer.unref?.();
  return true;
}


export async function startPlaylistHlsJob({ id, playlist, advertisements = [], adBreakIntervalMinutes = 0, tenantId, onExit = null, restart = true, attempt = 0 }) {
  if (!Array.isArray(playlist) || playlist.length === 0) throw new Error('A playlist precisa ter ao menos um item.');
  const items = [];
  for (const item of playlist) {
    if (!item.source) continue;
    items.push({ ...item, safeSource: await validateInputUrl(item.source) });
  }
  if (!items.length) throw new Error('A playlist não possui fontes válidas.');
  const eligibleAds = advertisements.filter(ad => ad.active && ad.media_url).map(ad => ad.media_url);
  const ordered = [];
  let elapsed = 0;
  let nextBreak = adBreakIntervalMinutes > 0 ? adBreakIntervalMinutes * 60 : Infinity;
  for (const item of items) {
    ordered.push(item.safeSource);
    elapsed += Number(item.duration_seconds || 0);
    if (eligibleAds.length && elapsed >= nextBreak) {
      for (const ad of eligibleAds) ordered.push(await validateInputUrl(ad));
      nextBreak += adBreakIntervalMinutes * 60;
    }
  }
  const listDir = path.join(storageRoot, 'playlists');
  fs.mkdirSync(listDir, { recursive: true });
  const listPath = path.join(listDir, `tenant-${String(tenantId).replace(/[^a-zA-Z0-9_-]/g,'_')}-schedule-${id}.ffconcat`);
  const escape = value => String(value).replace(/'/g, "'\\''");
  fs.writeFileSync(listPath, `ffconcat version 1.0\n${ordered.map(source => `file '${escape(source)}'`).join('\n')}\n`, 'utf8');
  if (processes.has(String(id))) throw new Error('Esta programação já está em execução.');
  const outputDir = path.join(storageRoot, 'hls', `tenant-${String(tenantId).replace(/[^a-zA-Z0-9_-]/g,'_')}`, `job-${id}`);
  fs.mkdirSync(outputDir, { recursive: true });
  const playlistPath = path.join(outputDir, 'index.m3u8');
  const args = [
    '-hide_banner','-nostdin','-y','-stream_loop','-1','-safe','0','-f','concat','-i',listPath,
    '-map','0:v:0?','-map','0:a:0?','-c:v','libx264','-preset',process.env.FFMPEG_PRESET || 'veryfast',
    '-tune','zerolatency','-c:a','aac','-b:a','128k','-f','hls','-hls_time','4','-hls_list_size','12',
    '-hls_flags','delete_segments+append_list+independent_segments','-hls_segment_filename',path.join(outputDir,'segment-%06d.ts'),playlistPath
  ];
  const child = spawn(ffmpegPath, args, { stdio: ['ignore','ignore','pipe'], windowsHide: true });
  const record = { child, startedAt: new Date().toISOString(), lastError: '', listPath };
  child.stderr.on('data', chunk => { record.lastError = String(chunk).slice(-2000); });
  await new Promise((resolve, reject) => {
    child.once('spawn', resolve);
    child.once('error', err => reject(new Error(`Falha ao executar FFmpeg (${ffmpegPath}): ${err.message}`)));
  });
  child.on('exit', (code, signal) => {
    processes.delete(String(id));
    record.exitCode = code; record.signal = signal;
    if (record.stopping) return;
    if (restart && restartPolicies.has(String(id)) && !restartPolicies.get(String(id)).stopping) {
      const policy = restartPolicies.get(String(id));
      if (policy.attempts < policy.maxAttempts) {
        policy.attempts += 1;
        const delay = Math.min(30000, 1000 * (2 ** Math.min(policy.attempts - 1, 5)));
        policy.timer = setTimeout(() => startPlaylistHlsJob({ id, playlist, advertisements, adBreakIntervalMinutes, tenantId, onExit, restart, attempt: policy.attempts })
          .then(info => onExit?.({ type: 'restarted', ...info, attempt: policy.attempts }))
          .catch(error => onExit?.({ type: 'restart-error', error: error.message, attempt: policy.attempts })), delay);
        policy.timer.unref?.();
      } else { restartPolicies.delete(String(id)); onExit?.({ type: 'exhausted', code, signal }); }
    } else onExit?.({ type: 'exit', code, signal, error: record.lastError });
  });
  child.on('error', err => { record.lastError = err.message; processes.delete(String(id)); });
  processes.set(String(id), record);
  if (restart && !restartPolicies.has(String(id))) restartPolicies.set(String(id), { attempts: 0, maxAttempts: 20, stopping: false });
  return { pid: child.pid || null, playlist: `/media/hls/tenant-${String(tenantId).replace(/[^a-zA-Z0-9_-]/g,'_')}/job-${id}/index.m3u8`, itemCount: ordered.length };
}
