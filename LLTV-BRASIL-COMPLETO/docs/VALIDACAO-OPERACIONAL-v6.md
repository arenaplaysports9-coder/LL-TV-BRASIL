# Plano de validação operacional — v6

## O que esta versão acrescenta

- Captura WASAPI loopback de um endpoint de reprodução selecionado para incorporar ao mix o áudio que o navegador estiver reproduzindo (incluindo o retorno do estúdio WebRTC).
- Ganho e mute independentes do retorno WebRTC dentro do mix.
- Script PowerShell para gerar uma fonte sintética HLS com FFmpeg, conferir playlist/segmentos, tentar compilar o Audio Bridge com .NET e verificar se o OBS está aberto.
- Instruções de roteamento dos endpoints virtuais para as fontes de áudio do OBS.

## Testes a executar em Windows 10/11

1. Instalar .NET 8 SDK, FFmpeg, OBS Studio e um driver de áudio virtual confiável.
2. Executar `apps/audio-bridge/windows/TESTE-LOCAL-WINDOWS.ps1`.
3. Compilar e abrir `LLTVAudioBridge.exe`.
4. Selecionar dois microfones, dois endpoints virtuais solo, um endpoint virtual de mix e o endpoint de reprodução usado pelo navegador WebRTC.
5. Conectar dois participantes remotos LiveKit em redes distintas e confirmar que ambos ouvem o retorno de vídeo/áudio conforme a configuração do estúdio.
6. No OBS, adicionar os endpoints virtuais de narrador, comentarista e mix como fontes separadas. Confirmar medidores, mute, ganho e ausência de realimentação.
7. Iniciar a grade automática pela API, deixar rodar pelo menos 60 minutos, confirmar rotação de playlist, intervalo comercial, segmentos HLS e player.
8. Encerrar o processo FFmpeg de teste e confirmar a tentativa de reinício registrada pela API. Repetir interrompendo a API para avaliar a retomada após reinicialização.
9. Fazer teste prolongado de 24 horas em VPS/servidor de produção, monitorando CPU, memória, espaço, atraso HLS, logs e falhas.

## Estado de validação desta entrega

O código e os scripts foram adicionados ao pacote. Não foi possível executar compilação .NET, teste WASAPI, sessão LiveKit entre locais, captura real no OBS ou ensaio de 24 horas neste ambiente Linux sem dispositivos Windows/OBS e sem infraestrutura LiveKit configurada. Esses itens permanecem pendentes de validação no computador de operação.
