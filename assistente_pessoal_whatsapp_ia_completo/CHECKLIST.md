# Checklist de implantação e testes — Conecta IA 2.3

- [ ] Repositório privado criado e código enviado.
- [ ] Serviço Render publicado com status Live.
- [ ] Disco persistente montado em `/var/data`.
- [ ] `GEMINI_API_KEY` configurada como segredo no Render.
- [ ] Modelo `gemini-2.5-flash-lite` selecionado.
- [ ] Senha administrativa cadastrada no primeiro acesso.
- [ ] QR Code escaneado e WhatsApp conectado.
- [ ] Mensagem de outro número aparece no histórico.
- [ ] Resposta automática chega ao WhatsApp.
- [ ] Mensagem enviada pelo próprio WhatsApp é registrada no histórico.
- [ ] Teste de identificação de nomes explicitamente mencionados.
- [ ] Teste de áudio recebido e transcrição.
- [ ] Teste de imagem recebida e descrição.
- [ ] Verificar limites gratuitos e política de dados do Gemini.
- [ ] Configurar backup e retenção do histórico.

Observação: respostas em áudio não estão habilitadas nesta versão; áudio recebido é transcrito e respondido em texto.

- [ ] Testar perguntas sobre notícias atuais e conferir os links das fontes enviados.
- [ ] Testar pedido de fotos/imagens e abrir o link de resultados do Google Imagens.
- [ ] Confirmar que perguntas gerais são respondidas sem encaminhamento desnecessário ao proprietário.

- [ ] Confirmar `DELETE_MESSAGE_CONTENT=true` no Render para não persistir conteúdo das mensagens.
- [ ] Enviar mensagem de teste e confirmar que o painel mantém apenas metadados, sem o texto.
- [ ] Confirmar que o histórico textual não fica disponível quando a exclusão automática está ativa.


## Teste de respostas em áudio
- [ ] `AUDIO_REPLY_MODE=voice` configurado no Render.
- [ ] `GEMINI_TTS_MODEL=gemini-2.5-flash-preview-tts` configurado.
- [ ] `GEMINI_TTS_VOICE=Kore` configurado.
- [ ] Build instala `ffmpeg-static` sem erro.
- [ ] Mensagem recebida gera resposta de voz OGG/Opus no WhatsApp.
- [ ] Se TTS falhar, resposta em texto é enviada como alternativa.


## Resposta no mesmo formato da mensagem

Configure `AUDIO_REPLY_MODE=same`: mensagens recebidas em texto recebem resposta em texto; áudios recebidos são transcritos, respondidos pela IA e enviados de volta como mensagem de voz. Se a geração ou conversão do áudio falhar, o sistema envia a resposta em texto como alternativa.
