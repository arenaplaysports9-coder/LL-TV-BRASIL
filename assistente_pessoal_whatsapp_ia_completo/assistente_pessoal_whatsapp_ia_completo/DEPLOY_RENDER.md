# Publicação do Conecta IA 2.3 no Render

1. Envie o conteúdo desta pasta para um repositório privado no GitHub.
2. No Render, crie um Web Service/Blueprint conectado ao repositório. O `render.yaml` configura o comando `npm install` e `npm start`.
3. Em Environment, adicione `GEMINI_API_KEY` com a chave criada no Google AI Studio. Mantenha `GEMINI_MODEL=gemini-2.5-flash-lite`.
4. Não adicione `OPENAI_API_KEY`: esta versão usa Gemini.
5. Confirme que o disco persistente está montado em `/var/data` e `DATA_DIR=/var/data`.
6. Faça deploy. Abra o endereço do serviço, cadastre a senha administrativa e escaneie o QR Code do WhatsApp.
7. Teste enviando uma mensagem de outro número para o WhatsApp conectado.

A camada gratuita do Gemini possui limites e pode variar por região/conta/modelo. O Render com plano Starter e disco pode ter cobrança. Nunca compartilhe a chave API ou senha administrativa.
