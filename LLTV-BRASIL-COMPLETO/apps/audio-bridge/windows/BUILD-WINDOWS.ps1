$ErrorActionPreference = 'Stop'
$project = Join-Path $PSScriptRoot 'LLTVAudioBridge/LLTVAudioBridge.csproj'
if (-not (Get-Command dotnet -ErrorAction SilentlyContinue)) {
  throw 'Instale o .NET 8 SDK antes de compilar o LLTV Audio Bridge.'
}
dotnet restore $project
dotnet publish $project -c Release -r win-x64 --self-contained true /p:PublishSingleFile=true -o (Join-Path $PSScriptRoot 'publish/win-x64')
Write-Host 'Executável publicado em apps/audio-bridge/windows/publish/win-x64'
