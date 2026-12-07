# Motor de transmissão FFmpeg/HLS

Este serviço é responsável por transformar uma fonte autorizada em segmentos HLS para o player WebTV.

Exemplo de teste local (substitua INPUT por arquivo ou URL autorizada):
```bash
ffmpeg -re -i INPUT -c:v libx264 -preset veryfast -c:a aac -f hls \
  -hls_time 4 -hls_list_size 8 -hls_flags delete_segments+append_list \
  ./storage/hls/live.m3u8
```
Não exponha endpoints de ingestão sem autenticação. Para produção, adicionar supervisor de processos, limites de recursos, validação de URLs, logs, health checks, reinício controlado e política de retenção.
