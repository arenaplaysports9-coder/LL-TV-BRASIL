# Changelog v6

- Audio Bridge: adicionada captura WASAPI loopback de um endpoint de reprodução escolhido, permitindo incorporar no mix o áudio que o navegador estiver reproduzindo (incluindo retorno de áudio do estúdio LiveKit/WebRTC).
- Controles independentes de ganho e mute para o retorno do navegador dentro do mix.
- Adicionado diagnóstico PowerShell para HLS sintético via FFmpeg, compilação .NET quando disponível e verificação de OBS em execução.
- Documentado roteamento de endpoints virtuais e limites do método de retorno por loopback.
- Adicionado plano de validação operacional no Windows e ensaio prolongado.

## Validações realizadas neste ambiente

- `npm test`: 3 testes aprovados.
- FFmpeg local: geração sintética HLS com playlist e segmentos concluída.
- .NET SDK, dispositivos Windows, OBS Studio e LiveKit de produção não estão disponíveis neste ambiente; compilação nativa, loopback WASAPI, WebRTC real, OBS e 24 horas permanecem sem validação.
