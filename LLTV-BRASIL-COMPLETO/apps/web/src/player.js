const video=document.getElementById('video');
const input=document.getElementById('src');
const status=document.getElementById('status');
let hls;
function play(){
  const src=input.value.trim();if(!src){status.textContent='Informe uma playlist HLS.';return;}
  if(hls){hls.destroy();hls=null;}
  if(video.canPlayType('application/vnd.apple.mpegurl')){video.src=src;video.play().catch(()=>{});status.textContent='HLS nativo ativado.';}
  else if(window.Hls&&Hls.isSupported()){hls=new Hls({enableWorker:true,lowLatencyMode:true});hls.loadSource(src);hls.attachMedia(video);
    hls.on(Hls.Events.MANIFEST_PARSED,()=>video.play().catch(()=>{}));
    hls.on(Hls.Events.ERROR,(_,data)=>{if(data.fatal)status.textContent=`Falha HLS: ${data.details}`;});
    status.textContent='Playlist carregada pelo HLS.js.';
  }else status.textContent='Este navegador não oferece suporte a HLS.';
}
document.getElementById('play').onclick=play;
const params=new URLSearchParams(location.search);if(params.has('src')){input.value=params.get('src');play();}
