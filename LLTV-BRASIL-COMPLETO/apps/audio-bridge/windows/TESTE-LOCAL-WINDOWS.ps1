param(
  [string]$Ffmpeg = "ffmpeg",
  [string]$Output = "$PSScriptRoot\..\..\..\..\..\storage\smoke-test"
)
$ErrorActionPreference = 'Stop'
Write-Host 'LLTV BRASIL - Diagnostico local Windows' -ForegroundColor Cyan

$ff = Get-Command $Ffmpeg -ErrorAction SilentlyContinue
if (-not $ff) { throw "FFmpeg nao encontrado. Instale FFmpeg ou informe -Ffmpeg com o caminho do executavel." }
New-Item -ItemType Directory -Force -Path $Output | Out-Null
$playlist = Join-Path $Output 'index.m3u8'
Get-ChildItem $Output -File -ErrorAction SilentlyContinue | Remove-Item -Force

Write-Host '[1/4] Gerando HLS de teste (padrao de video + audio sintetico)...'
$args = @('-hide_banner','-loglevel','error','-y','-f','lavfi','-i','testsrc2=size=1280x720:rate=30','-f','lavfi','-i','sine=frequency=1000:sample_rate=48000','-t','25','-c:v','libx264','-preset','ultrafast','-pix_fmt','yuv420p','-c:a','aac','-b:a','128k','-f','hls','-hls_time','4','-hls_list_size','0','-hls_segment_filename',(Join-Path $Output 'segment-%03d.ts'),$playlist)
& $ff.Source @args
if ($LASTEXITCODE -ne 0) { throw "FFmpeg terminou com codigo $LASTEXITCODE." }
if (-not (Test-Path $playlist)) { throw 'Playlist HLS nao foi criada.' }
$segments = @(Get-ChildItem $Output -Filter '*.ts')
if ($segments.Count -lt 2) { throw "Poucos segmentos HLS gerados: $($segments.Count)." }
Write-Host "  OK: playlist e $($segments.Count) segmentos gerados." -ForegroundColor Green

Write-Host '[2/4] Verificando .NET SDK para compilar o Audio Bridge...'
$dotnet = Get-Command dotnet -ErrorAction SilentlyContinue
if ($dotnet) {
  & dotnet --version
  & dotnet build (Join-Path $PSScriptRoot 'LLTVAudioBridge\LLTVAudioBridge.csproj') -c Release
  if ($LASTEXITCODE -ne 0) { throw 'Falha na compilacao do Audio Bridge.' }
  Write-Host '  OK: compilacao concluida.' -ForegroundColor Green
} else {
  Write-Warning '.NET SDK nao encontrado. Compilacao do Audio Bridge ficou pendente.'
}

Write-Host '[3/4] Verificando OBS Studio em execucao...'
$obs = Get-Process obs64 -ErrorAction SilentlyContinue
if ($obs) { Write-Host '  OK: OBS Studio esta aberto.' -ForegroundColor Green }
else { Write-Warning 'OBS Studio nao esta aberto; teste de captura/saidas deve ser feito manualmente.' }

Write-Host '[4/4] Limite do diagnostico:'
Write-Host '  Este teste confirma somente codificacao HLS local e, se disponivel, compilacao .NET.'
Write-Host '  Nao simula participantes WebRTC reais, driver virtual, sincronismo remoto ou ingestao OBS.'
Write-Host "  Arquivos de teste: $Output"
