# LLTV Audio Bridge para Windows

Aplicativo Windows Forms/.NET 8 com NAudio. Disponibiliza três saídas físicas/virtuais independentes: narrador, comentarista e mix. O mix também pode incorporar o retorno de áudio reproduzido pelo navegador/cliente WebRTC.

## Retorno WebRTC

1. No navegador que participa do estúdio remoto, configure a saída de áudio para um endpoint de reprodução dedicado (por exemplo, o endpoint de entrada de um cabo virtual de áudio instalado no Windows).
2. No Audio Bridge, selecione esse mesmo endpoint no campo **Retorno WebRTC (saída do navegador)**.
3. Selecione três endpoints de saída diferentes para narrador, comentarista e mix. Para disponibilizá-los ao OBS como fontes distintas, use endpoints virtuais separados.
4. Ajuste o ganho/mute do retorno na seção de mixagem.

O Audio Bridge captura o loopback do endpoint de reprodução escolhido com WASAPI e o inclui no barramento mix. Isso não substitui o cliente WebRTC: o navegador/cliente LiveKit precisa estar conectado e reproduzindo o áudio remoto. O retorno do navegador é incorporado ao mix, não disponibilizado como uma quarta saída isolada nesta versão.

## Compilação

Requisitos: Windows 10/11 x64, .NET 8 SDK e acesso ao NuGet.

```powershell
Set-ExecutionPolicy -Scope Process Bypass
.\BUILD-WINDOWS.ps1
```

## Diagnóstico FFmpeg / OBS / .NET

```powershell
.\TESTE-LOCAL-WINDOWS.ps1
```

O diagnóstico gera uma transmissão HLS sintética local, verifica segmentos, tenta compilar o aplicativo se o .NET SDK estiver instalado e verifica se o OBS está aberto. Ele não comprova uma transmissão real ao vivo nem uma sessão WebRTC entre locais diferentes.

## Driver virtual

O projeto não instala nem distribui driver virtual. Instale um driver/dispositivo virtual de áudio confiável e compatível com Windows, crie endpoints independentes e selecione-os nas listas. Sem endpoints virtuais, as saídas serão dispositivos físicos comuns e não aparecerão como fontes independentes dentro do OBS.

## Limitações conhecidas

- Não há ainda integração direta do Audio Bridge com a API LiveKit para receber trilhas por SDK nativo; o áudio remoto chega por loopback WASAPI da saída de áudio do navegador.
- A sincronização fina A/V e o atraso de retorno dependem do navegador, endpoint virtual, buffer e configuração do OBS; precisam de medição no ambiente final.
- A compilação e os testes de dispositivos precisam ser executados em um Windows real.
