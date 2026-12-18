$ErrorActionPreference = 'Stop'
$frontendRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$statePath = Join-Path $frontendRoot '.devtunnel/processes.json'
if (!(Test-Path -LiteralPath $statePath)) {
    Write-Output 'No managed tunnel session was found. Stop manually launched apps in their terminal or IDE.'
    return
}
$launchers = Get-Content -LiteralPath $statePath -Raw | ConvertFrom-Json
foreach ($launcher in $launchers) {
    $process = Get-Process -Id ([int]$launcher.Pid) -ErrorAction SilentlyContinue
    if (!$process -or $process.StartTime.ToUniversalTime().Ticks -ne [long]$launcher.StartedUtcTicks) { continue }
    $details = Get-CimInstance Win32_Process -Filter "ProcessId=$($process.Id)"
    if (!$details.CommandLine -or !$details.CommandLine.Contains([string]$launcher.Script)) {
        throw 'A recorded process no longer matches the tunnel launcher. It was left running.'
    }
    & taskkill.exe /PID $process.Id /T /F
}
Remove-Item -LiteralPath $statePath
Write-Output 'Stopped the managed frontend/backend session. The tunnel forwarding, database and MailDev are unchanged.'
