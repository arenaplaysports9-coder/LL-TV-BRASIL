# Atualização v7 — cadastro administrativo no primeiro acesso

- A tela inicial consulta `GET /api/setup/status`.
- Quando a base ainda não possui usuários, mostra formulário para nome, e-mail, senha e confirmação.
- O backend cria o primeiro administrador com bcrypt e entrega sessão JWT automaticamente.
- A operação é transacional e o endpoint recusa novas tentativas depois que existir qualquer usuário.
- O comando CLI `create-admin` também foi restringido à base sem usuários.
- A URL padrão do frontend agora usa `/api` na mesma origem; em implantação separada, pode ser definida por `window.LLTV_API_BASE`.
- Node.js fixado na linha 22 LTS (`.node-version` 22.16.0 e `engines.node` 22.x) para evitar build nativo com Node 26.

## Validação executada
- `node --check` nos arquivos JavaScript alterados: aprovado.
- `npm test`: 3 testes existentes aprovados.
- Teste HTTP integrado não executado neste ambiente porque as dependências da API não estão instaladas no pacote extraído (`dotenv` ausente). Validar após `npm install` no ambiente de implantação.
