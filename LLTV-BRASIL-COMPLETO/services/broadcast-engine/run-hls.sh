#!/usr/bin/env bash
set -euo pipefail
if [[ $# -lt 2 ]]; then echo "Uso: $0 <entrada_autorizada> <arquivo_saida.m3u8>"; exit 2; fi
INPUT="$1"; OUTPUT="$2"
mkdir -p "$(dirname "$OUTPUT")"
exec "${FFMPEG_PATH:-ffmpeg}" -hide_banner -loglevel warning -i "$INPUT" \
  -c:v libx264 -preset veryfast -c:a aac -b:a 128k -f hls \
  -hls_time 4 -hls_list_size 10 -hls_flags delete_segments+independent_segments "$OUTPUT"
