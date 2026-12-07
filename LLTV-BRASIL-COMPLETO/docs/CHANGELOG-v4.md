# Changelog v4 — 07/12/2026

- Adicionada tabela persistente de programação e histórico de execuções.
- Adicionadas rotas para criar, listar, pausar/ativar e excluir programações.
- Adicionada gestão de itens de playlist no painel.
- Adicionado painel Programação 24/7 com cadastro de grade e histórico recente.
- Adicionado motor FFmpeg para sequência de playlist em loop com anúncios inseridos entre conteúdos de acordo com intervalo configurado.
- Adicionada recuperação progressiva do FFmpeg com limite de 20 tentativas.
- Adicionada reconciliação de execuções após reinício da API.
- Testes automatizados existentes: 3 aprovados.
- Verificação `node --check` nos arquivos JS alterados: aprovada.
- Build Vite não executado: dependência `vite` não estava instalada neste ambiente.
- Nenhum teste de transmissão real com FFmpeg/LiveKit/OBS foi realizado nesta entrega.

- Incluído projeto-fonte Windows Forms/.NET 8 + NAudio para encaminhar narrador, comentarista e mix a três saídas selecionáveis. Requer dispositivos virtuais de áudio instalados e validação/compilação no Windows.
