# WebRTC, retorno de vídeo e motor FFmpeg — incremento técnico

## WebRTC / LiveKit
- A API emite tokens LiveKit assinados no servidor (`POST /api/rooms/:id/token`).
- A chave secreta LiveKit nunca é enviada ao navegador.
- O estúdio `apps/web/remote-studio.html` conecta via `livekit-client`, publica câmera/microfone e recebe faixas remotas.
- O retorno de vídeo é compartilhado pela sala: todos os participantes inscritos recebem as faixas de vídeo publicadas.
- Narrador e comentarista publicam microfones como faixas WebRTC distintas. A mixagem/saídas isoladas para OBS ainda dependem do Audio Bridge nativo e de um mixer de produção, não incluídos nesta entrega.

### Configuração
Defina no `.env` do servidor:
- `LIVEKIT_URL` — URL WSS pública do LiveKit.
- `LIVEKIT_API_KEY` e `LIVEKIT_API_SECRET` — credenciais do projeto LiveKit.
- Exponha HTTPS/WSS e configure TURN/UDP no servidor. Não use o segredo no frontend.
- Em produção, configure firewall, domínio e certificados TLS.

O Docker Compose contém um serviço LiveKit opcional no perfil `webrtc`. A configuração de exemplo deve receber chaves reais e ser ajustada para o domínio/IP público, firewall e TURN antes de uso externo.

## FFmpeg / HLS
- API: `POST /api/broadcast/jobs` inicia um processo FFmpeg gerenciado.
- API: `GET /api/broadcast/jobs` lista os trabalhos do tenant.
- API: `POST /api/broadcast/jobs/:id/stop` encerra um processo.
- Saída: `/media/hls/.../index.m3u8`, com segmentos TS.
- O Dockerfile instala FFmpeg; fora do Docker, instale FFmpeg no host e configure `FFMPEG_PATH`.
- `MEDIA_STORAGE` define o diretório persistente.

### Segurança operacional
A API aceita somente origens HTTP(S), RTMP(S) e SRT, rejeita credenciais embutidas e hosts locais em HTTP(S). Ainda assim, execute o serviço atrás de firewall e allowlist de origens confiáveis para reduzir riscos de SSRF e abuso de recursos. Limite CPU, memória, bitrate e quantidade de trabalhos por tenant antes de produção.

## O que esta etapa não conclui
- Audio Bridge nativo Windows com driver/dispositivo virtual WASAPI.
- Mixagem de narrador/comentarista e roteamento de canais para OBS.
- Agendador 24/7 com recuperação após reinicialização, EPG e inserção de comerciais em horários exatos.
- Orquestração multi-destino (YouTube/Facebook/RTMP) e gravação/backup automatizados.
- Teste real de WebRTC/HLS exige servidor LiveKit, FFmpeg instalado e origem de vídeo válida.
