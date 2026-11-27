# Checklist de implantação e validação

## Antes da publicação
- [ ] Node.js 22 LTS instalado.
- [ ] `npm install` concluído sem erros.
- [ ] `ADMIN_PASSWORD` definido com senha forte.
- [ ] `OPENAI_API_KEY` configurada apenas no ambiente do servidor.
- [ ] `.env` e `data/` excluídos do Git.
- [ ] Repositório privado criado.

## Render
- [ ] Blueprint conectado ao repositório.
- [ ] Variáveis secretas preenchidas.
- [ ] Disco persistente montado em `/var/data`.
- [ ] Health check `/health` respondendo.
- [ ] Serviço com uma única instância para evitar duas sessões concorrentes do WhatsApp.

## Testes funcionais
- [ ] Login administrativo.
- [ ] QR Code aparece e conecta a conta.
- [ ] Status muda para conectado.
- [ ] Mensagem de texto recebida e respondida.
- [ ] Resposta automática pode ser pausada globalmente.
- [ ] IA pode ser pausada por contato.
- [ ] Envio manual pelo painel.
- [ ] Áudio recebido é transcrito.
- [ ] Imagem recebida é interpretada.
- [ ] Resposta em áudio funciona, se habilitada.
- [ ] Reinicialização mantém sessão e histórico no disco persistente.
- [ ] Desconexão e reconexão são testadas.

## Antes de uso contínuo
- [ ] Teste com contatos que consentiram.
- [ ] Validar custos e limites da API OpenAI.
- [ ] Configurar backups e testar restauração.
- [ ] Revisar retenção e exclusão de conversas.
- [ ] Monitorar logs e falhas de conexão.


## Cadastro da primeira senha administrativa

Na primeira abertura do site, se `ADMIN_PASSWORD` não estiver definido no ambiente, será exibido o formulário para cadastrar e confirmar uma senha com pelo menos 12 caracteres. A senha é armazenada como hash com salt no arquivo `admin-credentials.json` dentro de `DATA_DIR`; não é salva em texto puro. No Render, mantenha o disco persistente montado em `/var/data` (`DATA_DIR=/var/data`) para que a senha continue válida após reinicializações e novos deploys. Se `ADMIN_PASSWORD` for definido manualmente nas variáveis do servidor, ele terá prioridade e o formulário inicial não será exibido.
