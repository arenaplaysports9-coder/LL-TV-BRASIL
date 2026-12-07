import { Room, RoomEvent, Track } from 'https://cdn.jsdelivr.net/npm/livekit-client@2.9.9/dist/livekit-client.esm.mjs';

const API = `${location.protocol}//${location.hostname}:3000/api`;
const $ = id => document.getElementById(id);
const token = sessionStorage.getItem('lltv_token');
let room;
function status(message){ $('status').textContent=message; }
function addTrack(track, participant, isLocal=false){
  const id=`tile-${participant.identity}`;
  let tile=document.getElementById(id);
  if(!tile){ tile=document.createElement('div');tile.className='video-tile';tile.id=id;
    const label=document.createElement('b');label.textContent=`${participant.name||participant.identity}${isLocal?' (você)':''}`;
    tile.appendChild(label);$('videos').appendChild(tile); }
  const element=track.attach();
  if(track.kind==='video'){element.autoplay=true;element.playsInline=true;}
  tile.appendChild(element);
}
function removeParticipant(participant){
  document.getElementById(`tile-${participant.identity}`)?.remove();
}
async function join(){
  if(!token){status('Faça login no painel LLTV antes de entrar no estúdio.');return;}
  const roomId=Number($('roomId').value);
  if(!roomId){status('Informe o ID numérico da sala.');return;}
  try{
    status('Solicitando credencial segura ao servidor...');
    const response=await fetch(`${API}/rooms/${roomId}/token`,{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${token}`},
      body:JSON.stringify({role:$('role').value,displayName:$('displayName').value||'Participante LLTV'})});
    const data=await response.json();if(!response.ok)throw new Error(data.error||'Falha ao obter token.');
    if(!data.serverUrl)throw new Error('LIVEKIT_URL não foi configurado no servidor.');
    room=new Room({adaptiveStream:true,dynacast:true});
    room.on(RoomEvent.TrackSubscribed,(track,publication,participant)=>addTrack(track,participant));
    room.on(RoomEvent.TrackUnsubscribed,(track,publication,participant)=>{track.detach().forEach(el=>el.remove());});
    room.on(RoomEvent.ParticipantDisconnected,p=>removeParticipant(p));
    room.on(RoomEvent.Disconnected,()=>status('Conexão encerrada.'));
    await room.connect(data.serverUrl,data.token);
    for(const p of room.remoteParticipants.values()){
      for(const pub of p.trackPublications.values()) if(pub.track) addTrack(pub.track,p);
    }
    $('join').disabled=true;$('leave').disabled=false;$('camera').disabled=$('role').value==='viewer';$('mic').disabled=$('role').value==='viewer';
    status(`Conectado à sala ${data.roomName}. Aguardando/recebendo retorno de vídeo e áudio.`);
  }catch(e){status(`Erro: ${e.message}`);}
}
$('join').onclick=join;
$('camera').onclick=async()=>{try{await room.localParticipant.setCameraEnabled(true);status('Câmera publicada.');}catch(e){status(`Câmera: ${e.message}`);}};
$('mic').onclick=async()=>{try{await room.localParticipant.setMicrophoneEnabled(true);status('Microfone publicado como faixa de áudio independente.');}catch(e){status(`Microfone: ${e.message}`);}};
$('leave').onclick=async()=>{if(room)await room.disconnect();$('videos').innerHTML='';$('join').disabled=false;$('leave').disabled=true;$('camera').disabled=true;$('mic').disabled=true;status('Você saiu da sala.');};
const q=new URLSearchParams(location.search);if(q.has('room'))$('roomId').value=q.get('room');
