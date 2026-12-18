param(
    [string]$TunnelUrl = $env:OIKIO_TUNNEL_URL,
    [switch]$Check
)
$ErrorActionPreference = 'Stop'
. "$PSScriptRoot/dev-tunnel-config.ps1"
$frontendRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
if (!$TunnelUrl) {
    $settings = Join-Path $frontendRoot '.devtunnel/settings.json'
    if (Test-Path -LiteralPath $settings) { $TunnelUrl = (Get-Content -LiteralPath $settings -Raw | ConvertFrom-Json).url }
}
if (!$TunnelUrl) { throw 'Supply -TunnelUrl https://YOUR-TUNNEL.devtunnels.ms or configure .devtunnel/settings.json.' }
$origin = Get-OikioDevTunnelOrigin $TunnelUrl
$hostName = ([Uri]$origin).Host
if ($Check) { Write-Output "Frontend: configuration devtunnel; public origin $origin; proxy to 127.0.0.1:8080"; return }
$cli = Join-Path $frontendRoot 'node_modules/@angular/cli/bin/ng.js'
if (!(Test-Path -LiteralPath $cli)) { throw 'Install frontend dependencies before starting the tunnel frontend.' }
# Fail rather than silently selecting a different port than the existing tunnel.
$probe = New-Object Net.Sockets.TcpClient
try {
    $probe.Connect('127.0.0.1', 4200)
    throw 'Port 4200 is already in use. Stop the previous Angular dev server, then run npm run start:tunnel.'
} catch [Net.Sockets.SocketException] {
    # The port is available.
} finally { $probe.Dispose() }
$previousCi = $env:CI
Push-Location $frontendRoot
try {
    $env:CI = 'true'
    Write-Output "Oikio frontend: $origin"
    & node $cli 'serve' '--configuration=devtunnel' '--host=0.0.0.0' '--port=4200' '--allowed-hosts' $hostName '--public-host' $origin
    if ($LASTEXITCODE -ne 0) { throw "Angular exited with code $LASTEXITCODE. See the startup log." }
} finally {
    $env:CI = $previousCi
    Pop-Location
}
