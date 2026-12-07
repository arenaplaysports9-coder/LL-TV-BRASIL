# Arquitetura

## Domínios
1. Plataforma: identidade, tenants, partidas, agenda, permissões e auditoria.
2. Mídia em tempo real: LiveKit/WebRTC para áudio e retorno de vídeo.
3. Broadcast: FFmpeg para transcodificação e HLS; armazenamento de segmentos.
4. Produção local: Audio Bridge e OBS Studio.
5. WebTV: player HLS, grade de programação, playlists e publicidade.

## Fluxo remoto
A fonte de vídeo autorizada entra no serviço de mídia. Narrador e comentarista recebem o mesmo feed com timestamps. Cada microfone é publicado como faixa independente. A produção monitora as faixas e o Audio Bridge recebe os canais. O OBS captura as saídas locais e combina com o vídeo de programa.

## Sincronização
O vídeo de retorno e o áudio devem compartilhar referência temporal. O operador mede o atraso de contribuição e ajusta o sync offset no OBS. Não presumir latência fixa: medir por sessão e exibir o valor observado.

## Escala
Começar com uma sala e dois convidados. Depois medir CPU, largura de banda, egress e número de participantes antes de aumentar a capacidade.
