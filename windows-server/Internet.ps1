param([ValidateSet('start','stop')][string]$Action)
$ErrorActionPreference = 'Stop'
$env:PSModulePath = "$PSHOME\Modules;$env:ProgramFiles\WindowsPowerShell\Modules"
Set-Location -LiteralPath $PSScriptRoot
$env:DG_INTERNET = '1'
$root = Join-Path $env:LOCALAPPDATA 'DetectiveGenius\Internet'
New-Item $root -ItemType Directory -Force | Out-Null
$info = Join-Path $root 'connector.json'
$guard = Join-Path $root 'internet.lock'
function Invoke-Backend([string]$Verb) {
    & "$PSHOME\powershell.exe" -NoProfile -ExecutionPolicy Bypass -File "$PSScriptRoot\Control.ps1" $Verb
    if ($LASTEXITCODE) { throw "Backend $Verb failed." }
}
function Get-Connector {
    if (Test-Path $info) {
        $record = Get-Content $info -Raw | ConvertFrom-Json
        $proc = Get-Process -Id $record.id -ErrorAction SilentlyContinue
        if ($proc -and $proc.ProcessName -eq 'cloudflared' -and $proc.StartTime.ToUniversalTime().Ticks.ToString() -eq $record.time) { return $proc }
    }
}
function Test-Public([string]$Origin) {
    $ws = [Net.WebSockets.ClientWebSocket]::new()
    $timeout = [Threading.CancellationTokenSource]::new(7000)
    try {
        $health = Invoke-RestMethod "$Origin/health/ready" -MaximumRedirection 0 -TimeoutSec 7
        if ($health.status -ne 'ready') { return $false }
        $stamp = Invoke-RestMethod "$Origin/desk-instance.txt?check=$nonce" -MaximumRedirection 0 -TimeoutSec 7
        if ($stamp.Trim() -ne $nonce) { return $false }
        $probe = Invoke-WebRequest -UseBasicParsing -Uri "$Origin/api/v1/desk" -Headers @{Origin=$Origin} -TimeoutSec 7 -MaximumRedirection 0
        if ($probe.StatusCode -ne 200) { return $false }
        $ws.ConnectAsync([Uri]($Origin.Replace('https://','wss://') + '/api/v1/ws'),$timeout.Token).GetAwaiter().GetResult() | Out-Null
        return $ws.State -eq 'Open'
    } catch { return $false }
    finally { $ws.Dispose(); $timeout.Dispose() }
}
try {
    $handle = [IO.File]::Open($guard,'OpenOrCreate','ReadWrite','None')
    try {
        $existing = Get-Connector
        if ($Action -eq 'stop') {
            if ($existing) { $existing.Kill(); $existing.WaitForExit(5000) | Out-Null }
            Invoke-Backend STOP
            Write-Host 'Tunnel closed. Docker database retained.'
            exit 0
        }
        if ($existing) { throw 'Connector already running. Use stop-local-server.bat first.' }
        $cf = (Get-Command cloudflared.exe -ErrorAction SilentlyContinue).Source
        if (!$cf) { throw 'Install cloudflared with winget install --id Cloudflare.cloudflared -e then reopen this launcher.' }
        if (!(Get-Command docker.exe -ErrorAction SilentlyContinue)) { throw 'Install Docker Desktop with Linux containers.' }
        docker info --format '{{.ServerVersion}}'
        if ($LASTEXITCODE) { throw 'Start Docker Desktop and wait for Engine running.' }
        $origin = "$env:DG_PUBLIC_URL".TrimEnd('/')
        if ($origin -and ($origin -notmatch '^https://[a-zA-Z0-9.-]+$' -or $env:DG_TUNNEL_ID -notmatch '^[a-fA-F0-9-]{36}$')) {
            throw 'Set DG_PUBLIC_URL and DG_TUNNEL_ID together for a named Cloudflare tunnel.'
        }
        Invoke-Backend START
        $local = (Get-Content (Join-Path $root 'endpoint.txt') -Raw).Trim()
        $nonce = [guid]::NewGuid().ToString()
        [IO.File]::WriteAllText("$PSScriptRoot\web\desk-instance.txt",$nonce)
        $log = Join-Path $root "logs\cf-$nonce.log"
        $arguments = "tunnel --no-autoupdate --url $local"
        if ($origin) { $arguments = "tunnel --no-autoupdate run $env:DG_TUNNEL_ID" }
        $tunnel = Start-Process -FilePath $cf -ArgumentList $arguments -WindowStyle Hidden -PassThru -RedirectStandardError $log -RedirectStandardOutput "$log.out"
        @{id=$tunnel.Id;time=$tunnel.StartTime.ToUniversalTime().Ticks.ToString()} | ConvertTo-Json | Set-Content $info
        Write-Host 'Checking the public route. Keep this window open.'
        $published = $false
        $ready = $false
        for ($i=0; $i -lt 50; $i++) {
            if ($tunnel.HasExited) { break }
            if (!$origin) {
                $match = Select-String -Path $log -Pattern 'https://[a-z0-9-]+\.trycloudflare\.com' | Select-Object -First 1
                if ($match) { $origin = $match.Matches[0].Value }
            }
            if ($origin -and !$published) {
                [IO.File]::WriteAllText("$root\public-origin",$origin)
                $published = $true
                Start-Sleep 1
            }
            if ($origin -and (Test-Public $origin)) { $ready=$true; break }
            Start-Sleep 2
        }
        if (!$ready) {
            if (!$tunnel.HasExited) { $tunnel.Kill() }
            throw "Public check failed. Use stop-local-server.bat. Check $log privately."
        }
        Write-Host "Verified game link: $origin" -ForegroundColor Green
        Write-Host ("WebSocket: " + $origin.Replace('https://','wss://') + '/api/v1/ws')
    } finally { $handle.Dispose() }
    while (!$tunnel.WaitForExit(60000)) {
        if (Test-Public $origin) { Write-Host 'Public connection ready.' }
        else { Write-Warning 'Public connection interrupted. Checking again in one minute.' }
    }
    Write-Host 'Public tunnel ended. Use stop-local-server.bat before restarting.'
} catch { Write-Host $_.Exception.Message -ForegroundColor Red; exit 1 }
