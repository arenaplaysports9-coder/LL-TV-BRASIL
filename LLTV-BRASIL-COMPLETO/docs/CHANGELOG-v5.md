# LLTV BRASIL — Changelog v5

## Audio Bridge Windows
- Adicionados controles de ganho independentes para narrador e comentarista.
- Adicionados mute independente nas saídas individuais.
- Adicionados ganho e mute por participante no bus de mixagem.
- Adicionado script PowerShell para publicar executável Windows x64 com .NET 8.
- Adicionado guia de roteamento de três endpoints para OBS.

## Validação desta versão
- Testes automatizados da API: 3 aprovados.
- A compilação C#/.NET não foi executada neste ambiente porque o .NET SDK não está instalado.
- Não foram executados testes de loopback com driver virtual, OBS, LiveKit ou transmissão FFmpeg real.

## Limitações conhecidas
- O aplicativo utiliza endpoints de áudio já instalados; não instala driver virtual.
- O recebimento direto dos tracks WebRTC pelo Audio Bridge ainda precisa ser implementado.
- Sincronização de áudio remoto com retorno de vídeo precisa de integração e teste ponta a ponta.
