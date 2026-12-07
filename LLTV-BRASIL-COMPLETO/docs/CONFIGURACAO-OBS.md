# Configuração OBS Studio

1. Instale o OBS Studio no computador da produção.
2. Instale/valide um dispositivo virtual de áudio compatível com Windows e reinicie o computador, se necessário.
3. Configure o LLTV Audio Bridge para publicar a mixagem no dispositivo virtual (quando o componente nativo estiver instalado).
4. No OBS: `Fontes` → `+` → `Captura de entrada de áudio`.
5. Selecione `LLTV Mix` ou a saída escolhida.
6. Desative monitoramento duplicado para evitar eco.
7. Faça teste privado de gravação e ajuste `Sincronização de áudio` nas propriedades avançadas.
8. Se necessário, adicione narrador e comentarista como fontes separadas para gravação multitrack.

A captura real depende da instalação do Audio Bridge e do driver virtual. Esta entrega ainda não inclui um driver de áudio virtual próprio.


## Áudio remoto e Windows
A versão atual ainda não entrega um driver virtual nem um Audio Bridge nativo. Para testes provisórios, instale um dispositivo de áudio virtual confiável no Windows (por exemplo, VB-CABLE) e configure o OBS para capturar a saída correspondente. Isso é apenas um caminho de teste, não substitui o Audio Bridge planejado com canais separados para narrador, comentarista e mixagem. Não instale drivers de origem desconhecida.
