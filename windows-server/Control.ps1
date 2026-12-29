param([ValidateSet('START','CHECK','STOP')][string]$Action)
$ErrorActionPreference = 'Stop'
# A PowerShell 7 or IDE parent can pass incompatible module paths to Windows PowerShell.
$env:PSModulePath = "$PSHOME\Modules;$env:ProgramFiles\WindowsPowerShell\Modules"
Set-Location -LiteralPath $PSScriptRoot
$internet = $env:DG_INTERNET -eq '1'
$root = Join-Path $env:LOCALAPPDATA 'DetectiveGenius\Server'
if ($internet) { $root = Join-Path $env:LOCALAPPDATA 'DetectiveGenius\Internet' }
$logs = Join-Path $root logs
$cluster = Join-Path $root postgres
$marker = Join-Path $root server.pid
$stopFile = Join-Path $root stop
$endpoint = Join-Path $root endpoint.txt
$lock = Join-Path $root launcher.lock
function Test-Active {
    if (!(Test-Path $marker)) { return $false }
    $number = [int](Get-Content $marker -Raw)
    $proc = Get-Process -Id $number -ErrorAction SilentlyContinue
    return ($null -ne $proc -and $proc.ProcessName -eq 'java')
}
function Test-Ready([string]$url) {
    try {
        $request = [Net.HttpWebRequest]::Create("$url/health/ready")
        $request.Proxy = $null
        $request.Timeout = 1800
        $request.AllowAutoRedirect = $false
        $response = $request.GetResponse()
        try { return ([int]$response.StatusCode -eq 200) } finally { $response.Dispose() }
    } catch { return $false }
}
function Get-Postgres {
    $dirs = @("$PSScriptRoot\postgres\bin")
    if (Test-Path "$cluster\PG_VERSION") {
        $pinned = Get-Content "$cluster\PG_VERSION" -Raw
        $dirs += "$env:ProgramFiles\PostgreSQL\$($pinned.Trim())\bin"
    }
    foreach ($v in 17,16,18) { $dirs += "$env:ProgramFiles\PostgreSQL\$v\bin" }
    foreach ($dir in $dirs) {
        if (Test-Path "$dir\pg_ctl.exe") { return $dir }
    }
    throw 'Install PostgreSQL 16 or 17 command line and server binaries. See README_SERVER.md.'
}
function Start-Container([string]$PasswordValue, [int]$PortNumber) {
    $container = 'dg-internet-postgres'
    $existing = docker container ls -a --filter "name=^/$container$" --format '{{.Names}}'
    if ($LASTEXITCODE) { throw 'Docker is unavailable.' }
    if ($existing -eq $container) {
        $info = (docker inspect --format '{{json .HostConfig.PortBindings}}' $container | ConvertFrom-Json).'5432/tcp'
        $label = docker inspect --format '{{.Config.Labels.dgowner}}' $container
        if ($label -ne 'desk' -or $info.Count -ne 1 -or $info[0].HostIp -ne '127.0.0.1' -or [int]$info[0].HostPort -ne $PortNumber) {
            throw 'Unexpected Docker container configuration. No changes made.'
        }
        if ((docker inspect --format '{{.State.Running}}' $container) -ne 'true') {
            docker start $container | Out-Null
            if ($LASTEXITCODE) { throw 'Could not start the existing game database.' }
        }
    } else {
        $env:POSTGRES_PASSWORD = $PasswordValue
        try {
            docker run -d --name $container --label dgowner=desk -e POSTGRES_USER=dg -e POSTGRES_PASSWORD -e POSTGRES_DB=postgres -p "127.0.0.1:$($PortNumber):5432" -v dg-internet-data:/var/lib/postgresql/data postgres:17-alpine | Out-Null
            if ($LASTEXITCODE) { throw 'Could not create PostgreSQL. Verify Docker Linux containers and the database port.' }
        } finally { $env:POSTGRES_PASSWORD = $null }
    }
    for ($i=0; $i -lt 45; $i++) {
        docker exec $container pg_isready -h 127.0.0.1 -U dg -d postgres | Out-Null
        if (!$LASTEXITCODE) { return }
        Start-Sleep 1
    }
    throw 'PostgreSQL readiness timeout.'
}
function Stop-Database {
    if ($internet) { return } # persistent Docker service, shared across restarts

    if (!(Test-Path "$cluster\postmaster.pid")) { return }
    $bin = Get-Postgres
    & "$bin\pg_ctl.exe" stop -D $cluster -m fast -w -t 45
    if ($LASTEXITCODE) { throw 'PostgreSQL shutdown failed. Keep the data folder intact.' }
}
function Get-LanAddress([string]$wanted) {
    if ($wanted -eq '127.0.0.1') { return $wanted } # explicit single-PC test only
    $options = @(Get-NetIPConfiguration | Where-Object { $_.NetAdapter.Status -eq 'Up' } |
        Sort-Object -Property @{Expression={if ($_.IPv4DefaultGateway) {0} else {1}}} |
        ForEach-Object { $_.IPv4Address.IPAddress } |
        Where-Object { $_ -match '^(192\.168\.|10\.|172\.(1[6-9]|2[0-9]|3[01])\.)' })
    if ($wanted -eq 'auto' -and $options.Count) { return $options[0] }
    if ($options -contains $wanted) { return $wanted }
    throw 'Connect to private Wi-Fi or a hotspot. Check address in server.json.'
}
function Start-CaseServer {
    if (Test-Active) { throw 'Already running. Use CHECK_SERVER.bat.' }
    $cfg = Get-Content .\server.json -Raw | ConvertFrom-Json
    $port = [int]$cfg.port
    $dbPort = [int]$cfg.databasePort
    if ($port -lt 1024 -or $port -gt 65535 -or $dbPort -lt 1024 -or $dbPort -gt 65535 -or $port -eq $dbPort) {
        throw 'Use two different ports between 1024 and 65535.'
    }
    $java = "$PSScriptRoot\runtime\bin\java.exe"
    if (!(Test-Path $java)) {
        $java = (Get-Command java.exe -ErrorAction SilentlyContinue).Source
        if (!$java) { throw 'Missing Java 21. Extract the complete Windows artifact or install Java 21.' }
    }
    $version = [Diagnostics.FileVersionInfo]::GetVersionInfo($java).ProductMajorPart
    if ($version -lt 21) { throw 'Java 21 or later required.' }
    if (!(Test-Path '.\lib\*.jar')) { throw 'Missing server libraries. Use the Windows build artifact, not the source folder.' }
    if ($internet) {
        $ip = '127.0.0.1'
        $dbPort = 55433
        if (!(Test-Path '.\web\index.html')) { throw 'Missing browser files. Extract the complete Windows ZIP.' }
    } else { $ip = Get-LanAddress $cfg.address }
    $url = "http://$($ip):$port"
    if ([Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners().Port -contains $port) {
        throw 'Game port busy. Check server.json.'
    }
    if (!$internet) { $bin = Get-Postgres }
    $secret = Join-Path $root password.dpapi
    Add-Type -AssemblyName System.Security
    $scope = [Security.Cryptography.DataProtectionScope]::CurrentUser
    if (!(Test-Path $secret)) {
        if (Test-Path "$cluster\PG_VERSION") { throw 'Missing local database key. Restore your backup.' }
        $bytes = New-Object byte[] 32
        $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
        try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
        [IO.File]::WriteAllBytes($secret, [Security.Cryptography.ProtectedData]::Protect($bytes, $null, $scope))
    }
    $password = [Convert]::ToBase64String([Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes($secret), $null, $scope))
    if ($internet) { Start-Container $password $dbPort } else {
    if (!(Test-Path "$cluster\PG_VERSION")) {
        $tmp = Join-Path $root ([guid]::NewGuid().ToString())
        try {
            [IO.File]::WriteAllText($tmp, $password, [Text.Encoding]::ASCII)
            & "$bin\initdb.exe" -D $cluster -U dg --auth=scram-sha-256 "--pwfile=$tmp" --encoding=UTF8 --locale=C
            if ($LASTEXITCODE) { throw 'Database initialization failed. Use a standard Windows account.' }
        } finally { Remove-Item -LiteralPath $tmp -ErrorAction SilentlyContinue }
    }
    if (Test-Path "$cluster\postmaster.pid") { Stop-Database }
    & "$bin\pg_ctl.exe" start -D $cluster -l "$logs\postgres.log" -o "-h 127.0.0.1 -p $dbPort" -w -t 45
    if ($LASTEXITCODE) { throw 'Database failed to start. See postgres.log.' }
    }
    $env:DG_CONTROL_DIR = $root
    $env:TRUSTED_PROXIES = $null
    $env:APP_HOST = $ip
    $env:APP_PORT = "$port"
    $env:APP_ENV = 'development'
    $env:PUBLIC_BASE_URL = $url
    $env:CORS_ALLOWED_ORIGINS = 'http://localhost,http://localhost:5173,http://127.0.0.1:5173'
    $env:DG_WEB_DIR = $null
    if (($internet -or $env:DG_UNATTENDED -eq '1') -and (Test-Path '.\web\index.html')) { $env:DG_WEB_DIR = Join-Path $PSScriptRoot web }
    if ($internet) {
        $env:TRUSTED_PROXIES = '127.0.0.1/32'
        $env:CORS_ALLOWED_ORIGINS = 'http://localhost'
        if ($env:DG_PUBLIC_URL) { $env:PUBLIC_BASE_URL = $env:DG_PUBLIC_URL }
    }
    $env:DB_MIGRATE_ON_START = 'true'
    $env:DATABASE_URL = "jdbc:postgresql://127.0.0.1:$dbPort/postgres"
    $env:DATABASE_USER = 'dg'
    $env:DATABASE_PASSWORD = $password
    $stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
    Set-Content $endpoint $url -Encoding ASCII
    Write-Host "Starting Detective Genius on $url. Logs in $logs"
    try {
        $child = Start-Process -FilePath $java -ArgumentList '-Xms64m -Xmx512m -cp "lib/*" com.detectivegenius.backend.MainKt' -WorkingDirectory $PSScriptRoot -WindowStyle Hidden -PassThru -RedirectStandardOutput "$logs\$stamp.log" -RedirectStandardError "$logs\$stamp-error.log"
        $env:DATABASE_PASSWORD = $null
        for ($i=0; $i -lt 90; $i++) {
            if ($child.HasExited) { throw "Server exited. See $logs" }
            if ((Test-Active) -and (Test-Ready $url)) {
                Write-Host "READY - Play online > $url - use STOP_SERVER.bat to finish."
                return
            }
            Start-Sleep -Seconds 1
        }
        throw 'Readiness timed out. Use CHECK_SERVER.bat and inspect logs before restarting.'
    } finally {
        if (!$child -or $child.HasExited) { Stop-Database }
    }
}
try {
    if ($Action -eq 'CHECK') {
        if (!(Test-Active)) { throw 'Server is not running.' }
        $address = (Get-Content $endpoint -Raw).Trim()
        if (!(Test-Ready $address)) { throw 'Java is running but health is not ready.' }
        Write-Host "READY $address"
        exit 0
    }
    New-Item -Path $logs -ItemType Directory -Force | Out-Null
    $handle = [IO.File]::Open($lock, 'OpenOrCreate', 'ReadWrite', 'None')
    try {
        if ($Action -eq 'START') { Start-CaseServer }
        else {
            if (Test-Active) {
                $idToWait = [int](Get-Content $marker -Raw)
                New-Item -Path $stopFile -ItemType File -Force | Out-Null
                Wait-Process -Id $idToWait -Timeout 45
            }
            Stop-Database
            Write-Host 'Server stopped.'
        }
    } finally { $handle.Dispose() }
} catch { Write-Host $_.Exception.Message -ForegroundColor Red; exit 1 }
