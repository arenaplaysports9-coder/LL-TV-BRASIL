# Roteamento do LLTV Audio Bridge para OBS

## Saídas que o aplicativo precisa enxergar

O aplicativo enumera os dispositivos de saída do Windows. Para entregar canais separados ao OBS, instale previamente um driver de áudio virtual confiável que exponha pelo menos três endpoints de reprodução independentes (Narrador, Comentarista e Mix). O Audio Bridge não instala nem cria um driver virtual.

## Configuração

1. Selecione os microfones de entrada do narrador e do comentarista.
2. Selecione três endpoints virtuais distintos nas saídas: Narrador, Comentarista e Mix.
3. Inicie o Audio Bridge e confira os medidores/retorno do próprio driver virtual.
4. No OBS, adicione três fontes `Captura de entrada de áudio` e selecione os endpoints virtuais correspondentes.
5. Renomeie as fontes para `LLTV — Narrador`, `LLTV — Comentarista` e `LLTV — Mix`.
6. Desative a captura duplicada do microfone físico no OBS para evitar eco e duplicação.
7. Para mixagem independente, mantenha os dois canais individuais e use o canal Mix apenas como referência ou saída de programa. Não some o Mix novamente aos canais individuais na mesma cena.

## Controles implementados

- Ganho independente de narrador e comentarista nas saídas individuais.
- Mute independente para cada saída individual.
- Ganho e mute independentes de cada participante dentro do bus Mix.
- Taxa de áudio interna: 48 kHz, mono, PCM 16-bit.

## Limitações e validação necessária

Este aplicativo usa endpoints já instalados no Windows. Ele ainda não instala driver virtual, não recebe os tracks WebRTC diretamente e não sincroniza automaticamente o áudio remoto com o retorno de vídeo. Compile e teste em Windows 10/11 com .NET 8 SDK, NAudio e um driver virtual instalado. Confirme no OBS os três dispositivos antes de uma transmissão pública.
