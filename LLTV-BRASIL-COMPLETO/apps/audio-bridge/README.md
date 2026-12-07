# LLTV Audio Bridge (Windows)

Objetivo: receber faixas remotas do servidor WebRTC e expor saídas locais independentes/mixadas para o OBS.

Esta primeira entrega contém o contrato e o esqueleto do aplicativo. A implementação de áudio de baixa latência no Windows exige escolher e empacotar um backend nativo (WASAPI) e um driver/dispositivo virtual compatível. Não é seguro fingir que um script Node sozinho cria um dispositivo de áudio virtual.

## Contrato funcional
- Autenticar dispositivo com credencial de curta duração.
- Selecionar sala e receber tracks `narrator` e `commentator`.
- Saídas: `LLTV Narrador`, `LLTV Comentarista`, `LLTV Mix`.
- Buffer adaptativo, medidor de nível, mute, reconexão e logs.
- Não gravar nem transmitir sem consentimento e autorização.

## Integração OBS provisória
Até o aplicativo nativo estar empacotado, use um dispositivo virtual de áudio instalado e aprovado pelo operador. No OBS, adicione uma fonte `Captura de entrada de áudio` para o dispositivo de mixagem. Consulte `docs/CONFIGURACAO-OBS.md`.


O código-fonte inicial do aplicativo nativo Windows está em `windows/LLTVAudioBridge`. Consulte `windows/README.md` para compilação e roteamento das três saídas. Ainda não há driver virtual próprio e a compilação/validação em Windows permanece pendente.
