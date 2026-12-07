# Plano de testes LLTV BRASIL

## Executado nesta entrega
- Verificação de sintaxe (`node --check`) de todos os arquivos JavaScript: aprovada.
- Testes Node (`node --test`): 3 testes aprovados, 0 falhas.
- Política básica de URL do FFmpeg: bloqueia protocolo file, localhost HTTP e credenciais embutidas; aceita sintaxe RTMP.

## Ainda não executado
- Instalação real das dependências npm / build Vite.
- Build Docker e subida dos serviços.
- Conexão com LiveKit real por dois ou mais dispositivos em redes distintas.
- Teste de câmera, microfone, retorno de vídeo, reconexão, latência e sincronização.
- Teste com fonte de vídeo real no FFmpeg e reprodução HLS em navegadores/dispositivos.
- OBS Studio, canais de áudio separados e Audio Bridge nativo Windows.
- Execução contínua 24 horas, reinício automático, agendamento de publicidade e recuperação após falha.

## Critério para liberar transmissão real
Não considerar produção liberada até concluir os testes acima em ambiente HTTPS/WSS, com TURN, firewall, limites de CPU/memória, monitoramento e fonte de vídeo autorizada.


## Testes do incremento de programação
- [ ] Cadastrar playlist com pelo menos dois vídeos com URL acessível pelo servidor.
- [ ] Cadastrar anúncios ativos com `media_url` acessível.
- [ ] Criar programação para horário próximo e verificar a criação do `schedule_run`.
- [ ] Confirmar que `/media/hls/.../index.m3u8` é publicado e reproduzível.
- [ ] Encerrar o processo FFmpeg de teste e verificar as tentativas automáticas de recuperação.
- [ ] Reiniciar a API durante uma programação e verificar reconciliação e retomada.
- [ ] Deixar o fluxo ativo por 24 horas e verificar logs, espaço em disco, segmentos HLS e estabilidade.

Os testes automatizados locais cobrem apenas contratos e validações existentes; os itens acima ainda exigem ambiente com FFmpeg e fontes reais.
