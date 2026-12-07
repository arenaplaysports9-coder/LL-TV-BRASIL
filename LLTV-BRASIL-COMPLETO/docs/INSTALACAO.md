# Instalação e execução

1. Instale Node.js 20 ou superior e FFmpeg no host (se não usar Docker).
2. Copie `.env.example` para `.env` e altere `JWT_SECRET`, credenciais LiveKit e origens permitidas.
3. Instale as dependências na raiz com `npm install`.
4. Crie o administrador com `npm run create-admin`.
5. Inicie a API com `npm start`.
6. Em outro terminal, entre em `apps/web` e execute `npm install` e `npm run dev`.
7. Acesse o endereço local informado pelo Vite.

Para usar o estúdio remoto, configure LiveKit público com WSS, TURN e portas UDP/TCP corretas. O endereço `LIVEKIT_URL` deve ser alcançável pelos navegadores dos participantes. Para usar o motor FFmpeg, o host precisa alcançar a URL da fonte de vídeo e ter armazenamento persistente suficiente.

## Docker
`docker compose up --build` sobe a API com FFmpeg. Para subir também o LiveKit local de desenvolvimento, use `docker compose --profile webrtc up --build`. A configuração de exemplo do LiveKit não substitui domínio público, TLS/WSS, TURN e firewall de produção.
