# v10 — Diagnóstico de resposta HTML no acesso

- A interface verifica o Content-Type antes de converter respostas da API em JSON.
- Se o servidor devolver HTML, o usuário recebe uma mensagem explicativa com o endereço consultado, em vez de `Unexpected token '<'`.
- Rotas `/api` inexistentes retornam erro 404 em JSON.
- Mantidos o botão de acesso à conta cadastrada e o cadastro inicial de administrador.
- Esta correção melhora o diagnóstico; a implantação precisa ser verificada no Render para confirmar a origem do HTML.
