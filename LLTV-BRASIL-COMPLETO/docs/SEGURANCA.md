# Segurança e privacidade

- Troque todos os segredos de exemplo antes de expor qualquer serviço.
- Use HTTPS/WSS e TURN com credenciais temporárias.
- Nunca publique chaves LiveKit no frontend.
- Adote tokens de sala de curta duração e permissões de publicar/assinar separadas.
- Implemente rate limiting, bloqueio por tentativas, MFA para administradores e política de senha.
- Aplique isolamento por tenant em todas as consultas (a base inicial já inclui tenant_id em entidades principais; revisar e ampliar antes de produção).
- Registre auditoria sem armazenar senhas ou tokens.
- Obtenha autorização para vídeo, áudio, gravações e redistribuição.
- Defina retenção, consentimento e acesso às gravações.


## Primeiro acesso e administrador principal

- O endpoint `GET /api/setup/status` informa se ainda não existe nenhum usuário.
- O endpoint `POST /api/setup/initial-admin` aceita nome, e-mail e senha com no mínimo 12 caracteres.
- A criação é executada em transação SQLite e só ocorre quando a tabela `users` está vazia; requisições concorrentes não podem criar dois administradores iniciais.
- A senha é armazenada com bcrypt (12 rounds) e a resposta entrega um JWT para iniciar a sessão.
- Depois do primeiro usuário, o endpoint retorna HTTP 409 e o formulário inicial não é exibido.
- Em caso de perda de acesso, não reabra o cadastro público: use um procedimento administrativo seguro no banco, com backup prévio.
