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


## Versão 2.4 — pesquisa na web e imagens

- O Gemini pode usar Google Search grounding para pesquisar notícias, acontecimentos e informações atuais.
- Quando houver fontes retornadas pelo Google Search, o bot inclui os links no texto enviado pelo WhatsApp.
- Em pedidos de fotos/imagens, o bot também inclui um link direto para resultados visuais do Google Imagens. O link abre os resultados no navegador; esta função não baixa nem anexa automaticamente as fotografias.
- O assistente responde diretamente a perguntas gerais, sem pedir ao proprietário para verificar. Não inventa dados pessoais ou compromissos em nome do proprietário e informa quando não encontra confirmação confiável.
- Configure `WEB_SEARCH_ENABLED=true` no Render para ativar a pesquisa (padrão: ativada). O uso de grounding está sujeito à disponibilidade, aos limites e às condições de uso da API Gemini.


## Privacidade: exclusão automática do conteúdo das mensagens

A configuração `DELETE_MESSAGE_CONTENT=true` (padrão recomendado) impede que textos recebidos/enviados, transcrições de áudio e descrições de imagens sejam armazenados no arquivo de conversas do servidor. O assistente processa a mensagem em memória para produzir a resposta e, em seguida, o banco mantém somente metadados mínimos da conversa (por exemplo, identificador/telefone, nome de perfil quando fornecido, quantidade e horário da atividade e estado de automação). Mensagens antigas salvas por versões anteriores são removidas do banco quando a versão inicia.

Com essa opção ativada, o histórico textual deixa de estar disponível para consultas posteriores e a IA não consegue recuperar o conteúdo de mensagens antigas. O recurso não apaga mensagens do aplicativo WhatsApp dos celulares nem usa a função “apagar para todos”; afeta somente a cópia armazenada pelo servidor.

Para manter histórico textual, defina `DELETE_MESSAGE_CONTENT=false` no ambiente do servidor. Isso desativa a exclusão automática e volta a armazenar mensagens no servidor.


## Respostas automáticas em áudio (versão 2.6)

O Conecta IA agora pode transformar cada resposta textual do Gemini em uma mensagem de voz em português brasileiro. A síntese usa o modelo `gemini-2.5-flash-preview-tts`, e o FFmpeg converte o áudio para OGG/Opus antes do envio como mensagem de voz do WhatsApp. Se a síntese ou conversão falhar, o sistema envia a resposta em texto como alternativa.

Variáveis no Render:
- `AUDIO_REPLY_MODE=voice` — envia resposta em áudio (padrão).
- `AUDIO_REPLY_MODE=both` — envia texto e áudio.
- `AUDIO_REPLY_MODE=text` — envia somente texto.
- `GEMINI_TTS_MODEL=gemini-2.5-flash-preview-tts`
- `GEMINI_TTS_VOICE=Kore`

A geração de áudio depende de disponibilidade, limites e cobrança/condições do modelo TTS na conta Google AI. O modo de áudio não é garantia de gratuidade.


## Resposta no mesmo formato da mensagem

Configure `AUDIO_REPLY_MODE=same`: mensagens recebidas em texto recebem resposta em texto; áudios recebidos são transcritos, respondidos pela IA e enviados de volta como mensagem de voz. Se a geração ou conversão do áudio falhar, o sistema envia a resposta em texto como alternativa.

### Permanência da conexão WhatsApp
A sessão é persistida em `DATA_DIR/whatsapp-auth` e recarregada automaticamente após reinícios. No Render, configure `DATA_DIR=/var/data`, mantenha o Persistent Disk montado em `/var/data` e execute apenas uma instância. A reconexão automática tenta novamente com espera progressiva. Isso permite operação contínua quando a hospedagem está ativa, mas não garante conexão eterna/24x7: se o WhatsApp revogar a sessão ou retornar `loggedOut`, será necessário escanear um novo QR Code. Mantenha um plano Render que não suspenda o serviço; podem existir custos.
