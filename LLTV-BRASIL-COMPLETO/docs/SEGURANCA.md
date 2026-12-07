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
