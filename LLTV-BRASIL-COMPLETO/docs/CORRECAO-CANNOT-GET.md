# Correção do erro `Cannot GET /` no Render

O serviço Express da API agora também publica a interface web existente em `apps/web`.
A rota `/` entrega `apps/web/index.html` e os recursos `/src/style.css`, `/src/main.js`,
`/player.html` e `/remote-studio.html` são servidos pela mesma origem. As rotas `/api/*`
continuam no mesmo servidor.

## Configuração recomendada no Render

- Root Directory: deixar vazio (raiz do repositório)
- Build Command: `npm install`
- Start Command: `npm start`
- Node: 22.x (definido em `.node-version` e `engines`)

Se o serviço estiver configurado com Root Directory `apps/api`, alterar para a raiz do
repositório, pois o `package.json` com os workspaces está na raiz.

Depois do deploy, conferir `https://SEU-SERVICO.onrender.com/api/health` e abrir
`https://SEU-SERVICO.onrender.com/`. No primeiro acesso, a interface consulta
`/api/setup/status` e mostra o cadastro do administrador se ainda não houver usuários.
