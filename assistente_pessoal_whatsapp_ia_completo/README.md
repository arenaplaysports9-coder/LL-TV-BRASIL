# Conecta IA — Assistente Pessoal para WhatsApp

Painel web responsivo para administrar um assistente pessoal conectado a uma conta WhatsApp por QR Code. O projeto usa Node.js, Express, Baileys e OpenAI.

## Recursos
- Painel web responsivo com autenticação administrativa.
- Conexão do WhatsApp por QR Code e tentativa de reconexão.
- Ativação/desativação global das respostas automáticas.
- Controle individual da IA por conversa.
- Histórico local das conversas.
- Envio manual de mensagens pelo painel.
- Recebimento de texto, áudio e imagem.
- Transcrição de áudio, análise de imagem e geração de respostas com OpenAI.
- Resposta em áudio ou texto, conforme `AUDIO_REPLY_MODE`.
- Persistência da sessão WhatsApp e histórico em `DATA_DIR`.

## Executar localmente
1. Instale Node.js 22 LTS ou superior.
2. Extraia o ZIP e abra a pasta do projeto no terminal.
3. Execute `npm install`.
4. Copie `.env.example` para `.env`.
5. Defina `ADMIN_PASSWORD` e `OPENAI_API_KEY` no `.env`.
6. Execute `npm start` e acesse `http://localhost:3000`.
7. Entre no painel, aguarde o QR Code e escaneie em WhatsApp > Aparelhos conectados > Conectar aparelho.

## Publicar no Render
O arquivo `render.yaml` contém o serviço web, variáveis e disco persistente. Crie um repositório privado no GitHub, envie os arquivos do projeto e crie um Blueprint no Render apontando para esse repositório. Preencha `ADMIN_PASSWORD` e `OPENAI_API_KEY` como variáveis secretas no Render. O disco persistente é necessário para manter a sessão e os dados após reinicializações.

## Variáveis principais
- `ADMIN_PASSWORD`: senha forte para entrar no painel.
- `OPENAI_API_KEY`: chave da API OpenAI (somente no servidor).
- `OPENAI_MODEL`: modelo para respostas e análise de imagem.
- `OPENAI_TRANSCRIPTION_MODEL`: modelo de transcrição.
- `OPENAI_TTS_MODEL`: modelo de geração de voz.
- `OPENAI_TTS_VOICE`: voz usada no áudio.
- `AUDIO_REPLY_MODE`: `same`, `text` ou `voice`.
- `DATA_DIR`: diretório persistente para sessão e histórico.

## Segurança e limitações importantes
- Nunca publique `.env`, credenciais ou a pasta `data` no GitHub.
- Use HTTPS e uma senha administrativa longa e exclusiva.
- O painel é administrativo; não exponha publicamente a senha nem compartilhe o endereço com terceiros.
- A integração Baileys é uma biblioteca não oficial e não é afiliada nem endossada pelo WhatsApp/Meta. A disponibilidade, estabilidade e compatibilidade podem mudar; a conta pode ser desconectada ou sofrer restrições conforme os termos e mecanismos da plataforma.
- Use apenas para atendimento legítimo, individual e consentido. Não use para spam, disparos em massa ou mensagens não solicitadas.
- O assistente se identifica como virtual e não deve fingir ser o proprietário, assumir compromissos ou inventar informações pessoais.
- Esta entrega é uma base funcional para implantação e testes. Antes de uso contínuo, faça testes reais, configure monitoramento, backups e uma política de retenção de dados adequada.


## Cadastro da primeira senha administrativa

Na primeira abertura do site, se `ADMIN_PASSWORD` não estiver definido no ambiente, será exibido o formulário para cadastrar e confirmar uma senha com pelo menos 12 caracteres. A senha é armazenada como hash com salt no arquivo `admin-credentials.json` dentro de `DATA_DIR`; não é salva em texto puro. No Render, mantenha o disco persistente montado em `/var/data` (`DATA_DIR=/var/data`) para que a senha continue válida após reinicializações e novos deploys. Se `ADMIN_PASSWORD` for definido manualmente nas variáveis do servidor, ele terá prioridade e o formulário inicial não será exibido.
