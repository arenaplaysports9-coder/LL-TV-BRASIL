# LLTV BRASIL – A CASA DAS LIGAS ALTERNATIVAS

Plataforma integrada iniciada do zero para administração esportiva, WebTV 24h, motor FFmpeg/HLS, publicidade, salas remotas de narração/comentários humanos e integração com OBS Studio.

> **Estado desta entrega:** fundação executável e organizada. Inclui API funcional inicial, autenticação JWT, cadastro de partidas, health check, estrutura Docker, serviço de mídia LiveKit opcional, motor FFmpeg/HLS básico, documentação e esqueleto do Audio Bridge Windows. Recursos que dependem de credenciais, servidor de mídia, dispositivo virtual de áudio ou infraestrutura externa precisam ser configurados e validados no ambiente real; não são declarados como já testados em produção.

## Requisitos
- Node.js 20+ (recomendado Node 22 LTS)
- Docker Desktop + Docker Compose (para execução integrada)
- FFmpeg instalado no host ou uso do container de mídia
- Para salas WebRTC: servidor LiveKit e credenciais
- Para publicação OBS: OBS Studio e um dispositivo de áudio virtual compatível

## Início rápido (API local)
```bash
cp .env.example .env
npm install
npm run dev
```
A API ficará em `http://localhost:3000`. Na primeira execução, o banco SQLite de desenvolvimento é criado automaticamente.

**Primeiro acesso:** abra o painel web. Se ainda não houver nenhum usuário cadastrado, o formulário de criação do administrador principal aparecerá automaticamente. Informe nome, e-mail e uma senha com pelo menos 12 caracteres. Após a criação, o cadastro público inicial é bloqueado automaticamente.

Alternativamente, em instalação local, o administrador pode ser criado pelo terminal (somente quando a tabela de usuários estiver vazia):
```bash
npm run create-admin -- --email admin@lltv.local --password "UseUmaSenhaForteCom12+"
```

Em hospedagem com frontend e API em serviços separados, configure `window.LLTV_API_BASE` no `apps/web/index.html` com a URL pública da API terminada em `/api` e configure `WEB_ORIGIN` na API com a origem do frontend.

## Execução com Docker
```bash
docker compose up --build
```
Consulte `docs/INSTALACAO.md` e `docs/CONFIGURACAO-OBS.md`.

## Estrutura
- `apps/api`: API REST, autenticação e dados
- `apps/web`: painel web inicial
- `services/broadcast-engine`: processamento FFmpeg/HLS
- `services/media-server`: configuração LiveKit
- `apps/audio-bridge`: esqueleto do aplicativo Windows para áudio
- `infra`: Docker, proxy e persistência
- `docs`: arquitetura, instalação, operação, segurança e testes

## Princípios
1. Um único projeto e uma única identidade visual.
2. Módulos integrados por API e banco de dados.
3. Senhas com hash, JWT, validação de entrada e controle de acesso.
4. Segredos apenas em variáveis de ambiente.
5. Não capturar ou retransmitir vídeo sem autorização do titular.
6. Não anunciar uma transmissão como operacional até completar os testes de ponta a ponta.

## Estado desta versão ampliada
A interface administrativa agora inclui primeiro acesso com criação única e protegida da conta de administrador principal, login, painel-resumo, cadastro de partidas, criação de registros de sala, cadastro de playlists vazias e cadastro/ativação de anúncios. A API inclui endpoints correspondentes. A criação de um registro de sala ainda não equivale a uma sala WebRTC operacional; para isso é necessário configurar LiveKit, gerar tokens de acesso e implementar os clientes de áudio/vídeo. O motor FFmpeg, o player HLS e o Audio Bridge também exigem implementação e testes adicionais.

## Próximas implementações
A base está preparada para evoluir para RBAC completo, gestão multi-tenant, salas LiveKit, convites temporários, player HLS, agendamento/playlist, inserção de comerciais, monitoramento, gravação e empacotamento do Audio Bridge.


## Incremento técnico — WebRTC e FFmpeg

Esta versão acrescenta emissão de tokens LiveKit no backend, uma página de estúdio remoto WebRTC, player HLS e gerenciamento inicial de processos FFmpeg. Consulte `docs/WEBRTC-FFMPEG.md` para configurar e conhecer as limitações. Esses componentes ainda exigem credenciais/infraestrutura reais e teste de ponta a ponta antes de uso ao vivo.


## Incremento v4 — programação automática e recuperação FFmpeg

Esta entrega acrescenta ao mesmo projeto:
- cadastro de grade com playlist, início, término opcional, repetição diária e intervalo de comerciais;
- gerenciamento de itens das playlists pelo painel;
- agendador persistente no backend, com verificação periódica da grade;
- montagem de sequência FFconcat com anúncios ativos inseridos entre conteúdos conforme o intervalo configurado;
- repetição contínua da sequência para operação de playlist em loop;
- política de reinício progressivo do FFmpeg, limitada a 20 tentativas;
- reconciliação do banco quando a API reinicia, marcando execuções antigas como interrompidas e permitindo retomar a grade.

### Limites que continuam explícitos
A inserção de comerciais ocorre entre itens da playlist, com base nas durações declaradas; não é uma inserção frame-accurate, SCTE-35 ou um sistema de anúncios dinâmicos. Os itens precisam ter URLs de mídia acessíveis pelo servidor e o FFmpeg precisa estar instalado. A grade diária usa o relógio UTC do servidor. O agendador não substitui monitoramento operacional, redundância de servidor nem validação 24/7 prolongada.

Ainda pendentes: Audio Bridge nativo com integração a dispositivo virtual Windows, mixagem independente validada no OBS, controle fino de programação/EPG, WebRTC validado com LiveKit/TURN/HTTPS, execução e monitoramento reais em VPS/Render, e testes reais de transmissão e recuperação.

## Audio Bridge Windows — versão v5

O projeto-fonte do Audio Bridge agora inclui ganho e mute independentes para narrador e comentarista, além do bus de mixagem. Para compilar no Windows com .NET 8 SDK, execute `apps/audio-bridge/windows/BUILD-WINDOWS.ps1` no PowerShell. Consulte `apps/audio-bridge/windows/OBS-ROUTING.md` antes de configurar as três fontes de áudio no OBS. O aplicativo depende de endpoints virtuais de áudio previamente instalados e não instala um driver virtual.


## Atualização v6 — retorno de áudio do estúdio remoto

A versão v6 acrescenta captura WASAPI loopback do áudio reproduzido pelo navegador e sua inclusão no barramento mix do Audio Bridge. Consulte `apps/audio-bridge/windows/README.md` e `docs/VALIDACAO-OPERACIONAL-v6.md`. O retorno depende de um endpoint de reprodução separado e de uma sessão WebRTC ativa no navegador; não equivale a uma integração nativa LiveKit no aplicativo Windows.

## Atualização v7 — cadastro inicial do administrador

No primeiro acesso, o painel detecta automaticamente a ausência de usuários e apresenta o formulário para criar a conta administrativa principal. A senha deve ter pelo menos 12 caracteres. Após o cadastro, o endpoint inicial é bloqueado e o usuário entra diretamente no painel. Consulte `docs/CHANGELOG-v7.md` e `docs/SEGURANCA.md`.

## Deploy no Render (API + interface no mesmo serviço)

Para publicar a plataforma completa em um único Web Service:

- **Root Directory:** vazio (raiz do repositório)
- **Build Command:** `npm install`
- **Start Command:** `npm start`
- **Runtime:** Node.js 22.x (já indicado em `.node-version` e `package.json`)
- **Health Check Path:** `/api/health`

A API Express também serve a interface de `apps/web`. Assim, a página inicial fica em `/`,
e os arquivos da interface são carregados pela mesma origem da API. Não configure o Root
Directory como `apps/api`, pois os workspaces e o comando `npm start` ficam na raiz.


### Acesso de usuários já cadastrados
Na página inicial, o botão **Acessar minha conta cadastrada** abre o formulário de login. O usuário informa o e-mail e a senha já cadastrados. No primeiro acesso, a tela de criação da conta administrativa continua sendo exibida até que o administrador inicial seja criado.


## Diagnóstico de resposta HTML no login (v10)

A interface agora valida o tipo de conteúdo antes de interpretar respostas da API como JSON e apresenta o endereço que respondeu incorretamente. O servidor também responde em JSON quando uma rota `/api` não existe. Para implantação no Render, use um único serviço Web apontando para a raiz do repositório, Build Command `npm install` e Start Command `npm start`; não publique `apps/web` como Static Site separado sem configurar `LLTV_API_BASE` para a URL pública da API.
