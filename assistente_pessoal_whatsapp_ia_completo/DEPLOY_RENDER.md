# Publicação no Render — passo a passo

## Antes de começar
- Conta no GitHub e no Render.
- Chave de API OpenAI.
- Projeto enviado para um repositório privado.

## GitHub
1. Crie um repositório privado chamado `assistente-pessoal-whatsapp-ia`.
2. Envie os arquivos e pastas do projeto para a raiz do repositório.
3. Não envie `.env`, `data/`, `whatsapp-auth/`, tokens ou chaves.

## Render
1. Abra o Render e selecione **New → Blueprint**.
2. Conecte o GitHub e escolha o repositório privado.
3. O Render localizará `render.yaml`.
4. Confirme a criação do serviço e do disco persistente.
5. Abra o serviço → **Environment** e informe: `ADMIN_PASSWORD` e `OPENAI_API_KEY`.
6. Salve as variáveis e aguarde o deploy.
7. Acesse a URL HTTPS gerada.
8. Entre com `ADMIN_PASSWORD` e escaneie o QR Code usando WhatsApp → Aparelhos conectados → Conectar aparelho.

## Variáveis opcionais
O `render.yaml` já define os valores padrão de modelo, voz, diretório de dados e modo de resposta. Você pode ajustar `OPENAI_MODEL`, `OPENAI_TRANSCRIPTION_MODEL`, `OPENAI_TTS_MODEL`, `OPENAI_TTS_VOICE`, `ASSISTANT_NAME`, `OWNER_NAME`, `SYSTEM_PROMPT` e `AUDIO_REPLY_MODE` em **Environment**.

## Cuidados
- Nunca envie sua chave OpenAI ou senha administrativa pelo chat.
- Não publique o repositório como público.
- Não remova o disco `/var/data`: ele guarda a sessão e o histórico.
- Use uma única instância para evitar concorrência na sessão.
- O serviço e o disco podem ter cobrança; confira os preços atuais antes de confirmar.
- A conexão QR via Baileys é não oficial e não tem garantia de permanência.


## Cadastro da primeira senha administrativa

Na primeira abertura do site, se `ADMIN_PASSWORD` não estiver definido no ambiente, será exibido o formulário para cadastrar e confirmar uma senha com pelo menos 12 caracteres. A senha é armazenada como hash com salt no arquivo `admin-credentials.json` dentro de `DATA_DIR`; não é salva em texto puro. No Render, mantenha o disco persistente montado em `/var/data` (`DATA_DIR=/var/data`) para que a senha continue válida após reinicializações e novos deploys. Se `ADMIN_PASSWORD` for definido manualmente nas variáveis do servidor, ele terá prioridade e o formulário inicial não será exibido.
