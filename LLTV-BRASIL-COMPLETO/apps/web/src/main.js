
const API = (window.LLTV_API_BASE || `${location.origin}/api`).replace(/\/$/, '');
const $ = s => document.querySelector(s);
let token = sessionStorage.getItem('lltv_token');
let currentTab = 'matches';
async function readApiJson(response) {
  const contentType = response.headers.get('content-type') || '';
  const raw = await response.text();
  if (!contentType.toLowerCase().includes('application/json')) {
    const isHtml = /^\s*<!doctype html|^\s*<html/i.test(raw);
    throw new Error(isHtml
      ? `A API devolveu uma página HTML em vez de JSON. Endereço consultado: ${response.url}. Verifique se o Render está executando o serviço pela raiz do projeto, com Start Command npm start.`
      : `Resposta inválida da API (${contentType || 'tipo não informado'}). Endereço: ${response.url}`);
  }
  try { return raw ? JSON.parse(raw) : {}; }
  catch { throw new Error(`A API retornou JSON inválido. Endereço: ${response.url}`); }
}
const modules = [
['Administração','Usuários, funções, permissões e auditoria'],['Gestão esportiva','Equipes, competições, partidas e agenda'],
['Remote Studio','Narrador, comentarista, produtor e salas'],['Retorno de vídeo','Vídeo compartilhado e sincronização'],
['Áudio remoto','WebRTC, canais separados e retorno'],['Mesa de áudio','Mixagem, filtros, ganho e monitoramento'],
['Audio Bridge','Saídas locais para o OBS no Windows'],['OBS Studio','Fontes, cenas, áudio e produção'],
['Motor FFmpeg','Ingestão, transcodificação e automação'],['WebTV 24 horas','Programação contínua e player HLS'],
['Playlists','Sequência de vídeos e transmissões'],['Publicidade','Anunciantes, campanhas e comerciais'],
['EPG','Guia eletrônico de programação'],['Armazenamento','Gravações, arquivos e retenção'],
['Backups','Cópias de segurança e restauração'],['Multi-tenant','Isolamento entre organizações'],
['White Label','Identidade visual por organização'],['Monitoramento','Saúde, latência, falhas e alertas']
];
async function api(path, options={}) {
  const res = await fetch(API+path,{...options,headers:{'Content-Type':'application/json',Authorization:`Bearer ${token}`,...options.headers}});
  const data = await readApiJson(res);
  if(!res.ok) throw new Error(data.error || `Erro HTTP ${res.status}`);
  return data;
}
function showDashboard(user){
  $('#loginView').hidden=true; $('#dashboard').hidden=false; $('#userbar').textContent=user?.name||'Usuário';
  loadTab(currentTab);
}
async function loadSummary(){
  const s=await api('/dashboard/summary');
  $('#stats').innerHTML=[['Partidas',s.matches],['Playlists',s.playlists],['Anúncios ativos',s.activeAdvertisements],['Salas ativas',s.activeRooms]]
    .map(([label,value])=>`<div class="stat"><strong>${value}</strong><span>${label}</span></div>`).join('');
}
function esc(v=''){return String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
async function loadTab(tab){
  currentTab=tab; document.querySelectorAll('.tab').forEach(b=>b.classList.toggle('active',b.dataset.tab===tab));
  const panel=$('#panel');
  try{
    if(tab==='matches'){
      const d=await api('/matches');
      panel.innerHTML=`<h2>Partidas</h2><form id="matchForm" class="formgrid">
      <input name="title" placeholder="Título da partida" required><input name="competition" placeholder="Competição">
      <input name="home_team" placeholder="Mandante" required><input name="away_team" placeholder="Visitante" required>
      <input name="kickoff_at" type="datetime-local"><input name="venue" placeholder="Estádio / local">
      <button>Cadastrar partida</button></form><div class="list">${d.matches.map(m=>`<div class="item"><div><b>${esc(m.home_team)} x ${esc(m.away_team)}</b><small>${esc(m.competition||'Sem competição')} • ${esc(m.status)}</small></div><button data-room="${m.id}">Criar sala remota</button></div>`).join('')||'<p class="notice">Nenhuma partida cadastrada.</p>'}</div>`;
      $('#matchForm').onsubmit=async e=>{e.preventDefault();const d=Object.fromEntries(new FormData(e.target));try{await api('/matches',{method:'POST',body:JSON.stringify(d)});await loadTab('matches');await loadSummary();}catch(x){alert(x.message)}};
      panel.querySelectorAll('[data-room]').forEach(b=>b.onclick=async()=>{try{const r=await api(`/matches/${b.dataset.room}/room`,{method:'POST',body:'{}'});alert(`Sala criada: ${r.roomCode}. A mídia em tempo real depende da configuração LiveKit.`);await loadSummary()}catch(x){alert(x.message)}});
    } else if(tab==='playlists'){
      const d=await api('/playlists');
      panel.innerHTML=`<h2>Playlists</h2><form id="playlistForm" class="formgrid"><input name="name" placeholder="Nome da playlist" required><input name="description" placeholder="Descrição"><button>Criar playlist vazia</button></form><div class="list">${d.playlists.map(p=>`<div class="item"><div><b>${esc(p.name)}</b><small>${esc(p.description||'')} • ${p.items.length} itens</small><small>${p.items.map((it,i)=>`${i+1}. ${esc(it.title)}`).join(' | ')}</small></div><div><button data-additem="${p.id}" class="secondary">Adicionar item</button> <button data-del="${p.id}" class="secondary">Excluir</button></div></div>`).join('')||'<p class="notice">Nenhuma playlist cadastrada.</p>'}</div>`;
      $('#playlistForm').onsubmit=async e=>{e.preventDefault();const d=Object.fromEntries(new FormData(e.target));try{await api('/playlists',{method:'POST',body:JSON.stringify({...d,items:[]})});await loadTab('playlists');await loadSummary()}catch(x){alert(x.message)}};
      panel.querySelectorAll('[data-del]').forEach(b=>b.onclick=async()=>{if(confirm('Excluir playlist?')){await api(`/playlists/${b.dataset.del}`,{method:'DELETE'});loadTab('playlists');loadSummary()}});
      panel.querySelectorAll('[data-additem]').forEach(b=>b.onclick=async()=>{const title=prompt('Título do vídeo/programa:');if(!title)return;const source=prompt('URL HTTP/HTTPS/RTMP da mídia:');if(!source)return;const duration=Number(prompt('Duração em segundos (0 se não souber):','0')||0);try{await api(`/playlists/${b.dataset.additem}/items`,{method:'POST',body:JSON.stringify({title,source,kind:'video',...(duration>0?{duration_seconds:duration}:{})})});await loadTab('playlists')}catch(x){alert(x.message)}});
    } else if(tab==='ads'){
      const d=await api('/advertisements');
      panel.innerHTML=`<h2>Publicidade</h2><form id="adForm" class="formgrid"><input name="name" placeholder="Nome do anúncio" required><input name="media_url" type="url" placeholder="URL da mídia"><input name="duration_seconds" type="number" min="1" value="30"><button>Cadastrar anúncio</button></form><div class="list">${d.advertisements.map(a=>`<div class="item"><div><b>${esc(a.name)}</b><small>${a.duration_seconds}s • ${a.active?'Ativo':'Inativo'}</small></div><button data-ad="${a.id}" data-active="${a.active?0:1}" class="secondary">${a.active?'Desativar':'Ativar'}</button></div>`).join('')||'<p class="notice">Nenhum anúncio cadastrado.</p>'}</div>`;
      $('#adForm').onsubmit=async e=>{e.preventDefault();const f=Object.fromEntries(new FormData(e.target));f.duration_seconds=Number(f.duration_seconds);try{await api('/advertisements',{method:'POST',body:JSON.stringify(f)});loadTab('ads');loadSummary()}catch(x){alert(x.message)}};
      panel.querySelectorAll('[data-ad]').forEach(b=>b.onclick=async()=>{await api(`/advertisements/${b.dataset.ad}/active`,{method:'PATCH',body:JSON.stringify({active:b.dataset.active==='1'})});loadTab('ads');loadSummary()});
    } else if(tab==='schedules'){
      const [pl,sc,runs]=await Promise.all([api('/playlists'),api('/schedules'),api('/schedules/runs')]);
      panel.innerHTML=`<h2>Programação automática 24/7</h2><p class="notice">O agendador verifica a grade a cada 5 segundos. Para iniciar, a playlist precisa conter URLs de mídia válidas e o FFmpeg deve estar instalado e acessível no servidor.</p><form id="scheduleForm" class="formgrid"><input name="name" placeholder="Nome da programação" required><select name="playlist_id" required>${pl.playlists.map(x=>`<option value="${x.id}">${esc(x.name)} (${x.items.length} itens)</option>`).join('')}</select><label>Início <input name="start_at" type="datetime-local" required></label><label>Término (opcional) <input name="end_at" type="datetime-local"></label><label>Intervalo comercial (minutos; 0 desativa) <input name="ad_break_interval_minutes" type="number" min="0" value="30"></label><label><input name="repeat_daily" type="checkbox"> Repetir diariamente</label><button ${pl.playlists.length?'':'disabled'}>Agendar transmissão</button></form><h3>Grade cadastrada</h3><div class="list">${sc.schedules.map(x=>`<div class="item"><div><b>${esc(x.name)}</b><small>${esc(x.playlist_name)} • ${new Date(x.start_at).toLocaleString()} • ${x.repeat_daily?'Diária':'Única'} • ${x.enabled?'Ativa':'Pausada'}</small></div><button data-schedule-toggle="${x.id}" data-enabled="${x.enabled?0:1}" class="secondary">${x.enabled?'Pausar':'Ativar'}</button></div>`).join('')||'<p class="notice">Nenhuma programação cadastrada.</p>'}</div><h3>Execuções recentes</h3><div class="list">${runs.runs.slice(0,10).map(x=>`<div class="item"><b>${esc(x.schedule_name)}</b><small>${esc(x.run_date)} • ${esc(x.status)} • ${esc(x.error||'')}</small></div>`).join('')||'<p class="notice">Nenhuma execução.</p>'}</div>`;
      $('#scheduleForm').onsubmit=async e=>{e.preventDefault();const f=Object.fromEntries(new FormData(e.target));try{await api('/schedules',{method:'POST',body:JSON.stringify({name:f.name,playlist_id:Number(f.playlist_id),start_at:new Date(f.start_at).toISOString(),end_at:f.end_at?new Date(f.end_at).toISOString():null,repeat_daily:e.target.repeat_daily.checked,ad_break_interval_minutes:Number(f.ad_break_interval_minutes),enabled:true})});await loadTab('schedules')}catch(x){alert(x.message)}};
      panel.querySelectorAll('[data-schedule-toggle]').forEach(b=>b.onclick=async()=>{await api(`/schedules/${b.dataset.scheduleToggle}/enabled`,{method:'PATCH',body:JSON.stringify({enabled:b.dataset.enabled==='1'})});loadTab('schedules')});
    } else if(tab==='rooms'){
      const d=await api('/rooms');
      panel.innerHTML=`<h2>Salas remotas</h2><p class="notice">As salas são cadastradas pela produção. A publicação/recepção real de áudio e vídeo depende da configuração do servidor LiveKit, credenciais e tokens de acesso.</p><div class="list">${d.rooms.map(r=>`<div class="item"><div><b>${esc(r.room_code)}</b><small>${esc(r.match_title)} • ${esc(r.status)}</small></div><a href="/remote-studio.html?room=${r.id}" target="_blank">Abrir estúdio</a></div>`).join('')||'<p class="notice">Nenhuma sala criada.</p>'}</div>`;
    } else {
      panel.innerHTML=`<h2>Mapa de módulos</h2><p class="notice">Catálogo integrado da plataforma. A presença de um módulo neste catálogo não significa que sua implementação esteja concluída; acompanhe os testes e entregas de cada componente.</p><div class="modulegrid">${modules.map(([n,d],i)=>`<div class="module"><b>${String(i+1).padStart(2,'0')} • ${esc(n)}</b><p class="notice">${esc(d)}</p></div>`).join('')}</div>`;
    }
  }catch(e){panel.innerHTML=`<p class="notice">Não foi possível carregar: ${esc(e.message)}</p>`;}
}
$('#accessAccount').addEventListener('click', () => {
  $('#accessAccount').hidden = true;
  $('#loginArea').hidden = false;
  $('#email').focus();
});
$('#backToStart').addEventListener('click', () => {
  $('#loginArea').hidden = true;
  $('#accessAccount').hidden = false;
  $('#message').textContent = '';
});

async function configureFirstAccess(){
  try {
    const response = await fetch(API + '/setup/status');
    const status = await readApiJson(response);
    if (response.ok && status.setupRequired) {
      $('#accessAccount').hidden = true;
      $('#loginArea').hidden = true;
      $('#login').hidden = true;
      $('#initialSetup').hidden = false;
      $('#accessTitle').textContent = 'Primeiro acesso';
      $('#accessDescription').textContent = 'Crie a conta do administrador principal da LLTV BRASIL. O cadastro será encerrado após a criação desta conta.';
    }
  } catch (error) {
    $('#message').textContent = 'Não foi possível verificar o primeiro acesso. Confira a conexão com a API.';
  }
}
$('#initialSetup').addEventListener('submit', async e => {
  e.preventDefault();
  const name = $('#adminName').value.trim();
  const email = $('#setupEmail').value.trim();
  const password = $('#setupPassword').value;
  const confirmation = $('#setupPasswordConfirm').value;
  if (password !== confirmation) { $('#message').textContent = 'As senhas não conferem.'; return; }
  $('#message').textContent = 'Criando conta administrativa...';
  try {
    const response = await fetch(API + '/setup/initial-admin', { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({name,email,password}) });
    const data = await readApiJson(response);
    if (!response.ok) throw new Error(data.error || 'Não foi possível criar a conta.');
    token = data.token;
    sessionStorage.setItem('lltv_token', token);
    showDashboard(data.user);
    await loadSummary();
  } catch (error) { $('#message').textContent = error.message; }
});

$('#login').addEventListener('submit',async e=>{
  e.preventDefault();$('#message').textContent='Conectando...';
  try{const r=await fetch(API+'/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:$('#email').value,password:$('#password').value})});const d=await readApiJson(r);if(!r.ok)throw new Error(d.error);token=d.token;sessionStorage.setItem('lltv_token',token);showDashboard(d.user);await loadSummary()}catch(x){$('#message').textContent=x.message}
});
$('#logout').onclick=()=>{sessionStorage.removeItem('lltv_token');location.reload()};
document.querySelectorAll('.tab').forEach(b=>b.onclick=()=>loadTab(b.dataset.tab));
configureFirstAccess();
if(token){api('/auth/me').then(async d=>{showDashboard(d.user);await loadSummary()}).catch(()=>{sessionStorage.removeItem('lltv_token');token=null})}
