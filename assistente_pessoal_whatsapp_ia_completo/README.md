# Conecta IA 2.3 — Assistente Pessoal para WhatsApp

Painel web responsivo para administrar um assistente pessoal conectado a uma conta WhatsApp por QR Code. Usa Node.js, Express, Baileys e Google Gemini Developer API.

## Recursos
- Painel web com cadastro inicial de senha administrativa.
- Conexão WhatsApp por QR Code e tentativa de reconexão.
- Ativação/desativação global e individual das respostas automáticas.
- Histórico local das mensagens recebidas e das mensagens enviadas pelo próprio número conectado.
- Envio manual de mensagens pelo painel.
- Recebimento de texto, áudio e imagem.
- Transcrição de áudio e análise de imagem usando Gemini.
- Respostas inteligentes usando Gemini, com contexto recente da conversa.
- Identificação de nomes explicitamente mencionados no histórico, sem adivinhar identidades.

## Executar localmente
1. Instale Node.js 22 LTS ou superior.
2. Extraia o ZIP e abra a pasta do projeto no terminal.
3. Execute `npm install`.
4. Copie `.env.example` para `.env`.
5. Defina `GEMINI_API_KEY` no `.env`; deixe `ADMIN_PASSWORD` vazio para cadastrar a senha na primeira abertura.
6. Execute `npm start` e acesse `http://localhost:3000`.
7. Entre no painel, aguarde o QR Code e escaneie em WhatsApp > Aparelhos conectados > Conectar aparelho.

## Publicar no Render
O `render.yaml` configura o serviço e um disco persistente em `/var/data`. Conecte o repositório ao Render e informe `GEMINI_API_KEY` nas variáveis privadas do serviço. Não é necessário informar chave da OpenAI. O disco persistente mantém sessão do WhatsApp, histórico e senha administrativa. O serviço usa plano Starter e disco persistente, que podem gerar custos no Render.

## Chave Gemini
Crie uma chave no Google AI Studio: https://aistudio.google.com/apikey. No Render, cadastre:
- `GEMINI_API_KEY`: chave secreta gerada no AI Studio.
- `GEMINI_MODEL`: `gemini-2.5-flash-lite` (modelo padrão desta versão).

A API Gemini oferece camada gratuita para determinados modelos, sujeita a limites, disponibilidade regional e políticas do Google. A camada gratuita não é ilimitada; consulte os limites e preços atuais em https://ai.google.dev/gemini-api/docs/pricing. No nível gratuito, os dados enviados podem ser usados pelo Google para melhorar produtos, conforme os termos aplicáveis. Evite enviar dados sensíveis.

## Áudio
O sistema transcreve áudios recebidos usando Gemini. Nesta versão, as respostas são enviadas em texto; síntese de voz não está habilitada porque a antiga função dependia da API paga da OpenAI.

## Segurança e limitações
- Nunca publique `.env`, credenciais ou a pasta `data` no GitHub.
- Nunca compartilhe sua chave Gemini ou senha administrativa no chat.
- Baileys é uma biblioteca não oficial e não é afiliada nem endossada pelo WhatsApp/Meta. A conta pode desconectar ou sofrer restrições.
- Use apenas para atendimento legítimo, individual e consentido; não faça spam nem disparos em massa.
- O assistente se identifica como virtual e não deve fingir ser o proprietário.
- Faça testes, backups e monitoramento antes de uso contínuo.

## Primeira senha administrativa
Se `ADMIN_PASSWORD` não estiver definido, o site mostra o formulário de cadastro inicial. A senha deve ter pelo menos 12 caracteres e é armazenada como hash com salt em `admin-credentials.json` dentro de `DATA_DIR`.
