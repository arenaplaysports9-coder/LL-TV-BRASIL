# Publicação do Conecta IA 2.5 no Render

1. Envie o conteúdo desta pasta para um repositório privado no GitHub.
2. No Render, crie um Web Service/Blueprint conectado ao repositório. O `render.yaml` configura o comando `npm install` e `npm start`.
3. Em Environment, adicione `GEMINI_API_KEY` com a chave criada no Google AI Studio. Configure `GEMINI_MODEL` com um modelo atualmente disponível na sua conta do Google AI Studio.
4. Não adicione `OPENAI_API_KEY`: esta versão usa Gemini.
5. Confirme que o disco persistente está montado em `/var/data` e `DATA_DIR=/var/data`.
6. Faça deploy. Abra o endereço do serviço, cadastre a senha administrativa e escaneie o QR Code do WhatsApp.
7. Mantenha `DELETE_MESSAGE_CONTENT=true` para não armazenar o conteúdo das mensagens no servidor.
8. Teste enviando uma mensagem de outro número para o WhatsApp conectado. Confirme que o assistente responde, mas o texto não permanece no histórico do servidor.

A camada gratuita do Gemini possui limites e pode variar por região/conta/modelo. O Render com plano Starter e disco pode ter cobrança. Nunca compartilhe a chave API ou senha administrativa.


### Respostas em áudio
Adicione/atualize estas variáveis no serviço Render:
- `AUDIO_REPLY_MODE` = `voice`
- `GEMINI_TTS_MODEL` = `gemini-2.5-flash-preview-tts`
- `GEMINI_TTS_VOICE` = `Kore`

A versão instala `ffmpeg-static` durante o build para converter o áudio gerado pelo Gemini para OGG/Opus. Se a síntese de voz falhar, o sistema envia a resposta em texto para não deixar a conversa sem retorno. Para receber texto e áudio, use `AUDIO_REPLY_MODE=both`.


## Resposta no mesmo formato da mensagem

Configure `AUDIO_REPLY_MODE=same`: mensagens recebidas em texto recebem resposta em texto; áudios recebidos são transcritos, respondidos pela IA e enviados de volta como mensagem de voz. Se a geração ou conversão do áudio falhar, o sistema envia a resposta em texto como alternativa.

## Sessão persistente e disponibilidade contínua (24 horas por dia, 7 dias por semana)

- A autenticação Baileys é gravada em `DATA_DIR/whatsapp-auth`. No Render, mantenha `DATA_DIR=/var/data` e o Persistent Disk montado exatamente em `/var/data`.
- Use uma única instância do serviço (não habilite autoscaling/múltiplas instâncias), pois a mesma sessão do WhatsApp não deve ser aberta simultaneamente em vários processos.
- Não remova, substitua ou formate o Persistent Disk entre deploys. A cada reinicialização o serviço carrega as credenciais salvas e tenta reconectar automaticamente.
- O código usa reconexão automática com espera progressiva, até 60 segundos entre tentativas.
- Para ficar disponível continuamente, mantenha o serviço em um plano que não suspenda a aplicação e que permita Persistent Disk. O plano e a infraestrutura podem ter custos.
- **Não é possível prometer conexão definitiva nem garantir 24/7:** quedas de internet, reinicializações, indisponibilidade do Render ou do WhatsApp podem interromper o serviço. Se o WhatsApp encerrar/inutilizar a sessão (`loggedOut`), revogar o aparelho conectado ou exigir nova autenticação, será necessário escanear outro QR Code. Isso não pode ser evitado pelo código.
- Não clique em “Desconectar WhatsApp”/logout no painel se quiser preservar a sessão.

Após o primeiro QR Code, em condições normais, os deploys e reinícios que preservarem o disco não devem exigir novo escaneamento.
