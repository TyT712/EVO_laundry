[CmdletBinding()]
param(
    [ValidateRange(1, 65535)]
    [int]$BackendPort = 5000,
    [string]$WorkerUrl = '',
    [string]$AdminSecret = '',
    [switch]$SkipBackendStart
)

$ErrorActionPreference = 'Stop'

function Test-ApiHealth([string]$Url) {
    try {
        $response = Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 2 -MaximumRedirection 0
        return ($response.StatusCode -eq 200)
    } catch {
        return $false
    }
}

$backend = $null
$tunnel = $null
$logPrefix = Join-Path ([IO.Path]::GetTempPath()) ('evo-demo-' + [Guid]::NewGuid().ToString('N'))

try {
    $cloudflared = Get-Command cloudflared -CommandType Application -ErrorAction SilentlyContinue |
        Select-Object -First 1
    $cloudflaredPath = if ($cloudflared) { $cloudflared.Source } else {
        @("$env:ProgramFiles\cloudflared\cloudflared.exe", "${env:ProgramFiles(x86)}\cloudflared\cloudflared.exe") |
            Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
    }
    if (-not $cloudflaredPath) {
        throw 'cloudflared is missing. Run: winget install --id Cloudflare.cloudflared -e. Then reopen PowerShell.'
    }

    $deployEnv = @{}
    $envFile = Join-Path $PSScriptRoot '.env.deploy'
    if (Test-Path -LiteralPath $envFile) {
        foreach ($line in Get-Content -LiteralPath $envFile -Encoding UTF8) {
            if ($line -match '^\s*(WORKER_URL|PROXY_ADMIN_SECRET|BACKEND_PORT)\s*=\s*(.*?)\s*$') {
                $deployEnv[$Matches[1]] = $Matches[2].Trim('"', "'")
            }
        }
    }

    if (-not $PSBoundParameters.ContainsKey('BackendPort') -and $deployEnv['BACKEND_PORT']) {
        $port = 0
        if (-not [int]::TryParse($deployEnv['BACKEND_PORT'], [ref]$port) -or $port -lt 1 -or $port -gt 65535) {
            throw 'BACKEND_PORT in .env.deploy must be an integer between 1 and 65535.'
        }
        $BackendPort = $port
    }
    if (-not $PSBoundParameters.ContainsKey('WorkerUrl')) {
        $WorkerUrl = [string]$deployEnv['WORKER_URL']
    }
    if (-not $PSBoundParameters.ContainsKey('AdminSecret')) {
        $AdminSecret = [string]$deployEnv['PROXY_ADMIN_SECRET']
    }
    $WorkerUrl = $WorkerUrl.TrimEnd('/')
    $useWorker = [bool]$WorkerUrl -and [bool]$AdminSecret
    if ([bool]$WorkerUrl -xor [bool]$AdminSecret) {
        Write-Warning 'Set both WORKER_URL and PROXY_ADMIN_SECRET to update the fixed gateway.'
    }
    if ($useWorker -and $WorkerUrl -notmatch '^https://[^/\\@?#\s]+$') {
        throw 'WORKER_URL must be the HTTPS origin of the Worker.'
    }

    $localUrl = "http://127.0.0.1:$BackendPort"
    if (-not (Test-ApiHealth "$localUrl/api/health")) {
        if ($SkipBackendStart) {
            throw "Backend health check failed at $localUrl/api/health. Start the backend or omit -SkipBackendStart."
        }
        $node = Get-Command node -CommandType Application | Select-Object -First 1
        $backendDir = (Resolve-Path (Join-Path $PSScriptRoot '..\..\backend')).Path
        Write-Host "Starting backend on port $BackendPort..."
        $previousPort = $env:PORT
        try {
            $env:PORT = [string]$BackendPort
            $backend = Start-Process -FilePath $node.Source -ArgumentList 'src/server.js' -WorkingDirectory $backendDir `
                -WindowStyle Hidden -PassThru -RedirectStandardOutput "$logPrefix-backend.out.log" `
                -RedirectStandardError "$logPrefix-backend.err.log"
        } finally {
            $env:PORT = $previousPort
        }

        $deadline = [DateTime]::UtcNow.AddSeconds(20)
        $healthy = $false
        while ([DateTime]::UtcNow -lt $deadline -and -not $backend.HasExited) {
            if (Test-ApiHealth "$localUrl/api/health") {
                $healthy = $true
                break
            }
            Start-Sleep -Milliseconds 500
        }
        if (-not $healthy) {
            throw "Backend health check failed at $localUrl/api/health. Check SQL Server and $logPrefix-backend.err.log."
        }
    }

    Write-Host 'Starting Cloudflare Quick Tunnel...'
    $tunnelLogs = @("$logPrefix-tunnel.out.log", "$logPrefix-tunnel.err.log")
    $tunnel = Start-Process -FilePath $cloudflaredPath -ArgumentList @('tunnel', '--url', $localUrl, '--no-autoupdate') `
        -WindowStyle Hidden -PassThru -RedirectStandardOutput $tunnelLogs[0] -RedirectStandardError $tunnelLogs[1]
    $deadline = [DateTime]::UtcNow.AddSeconds(30)
    $tunnelUrl = $null
    while ([DateTime]::UtcNow -lt $deadline -and -not $tunnel.HasExited) {
        $log = Get-Content -LiteralPath $tunnelLogs -Raw -ErrorAction SilentlyContinue
        $match = [regex]::Match(($log -join "`n"), 'https://[a-z0-9-]+\.trycloudflare\.com\b')
        if ($match.Success) {
            $tunnelUrl = $match.Value
            break
        }
        Start-Sleep -Milliseconds 500
    }
    if (-not $tunnelUrl) {
        throw "No Quick Tunnel URL found within 30 seconds. Check $($tunnelLogs[1])."
    }

    $workerStatus = 'Skipped (fixed gateway not configured)'
    if ($useWorker) {
        Write-Host 'Updating Worker origin and waiting for API health...'
        try {
            $update = Invoke-RestMethod -Method Post -Uri "$WorkerUrl/__update-origin" `
                -Headers @{ Authorization = "Bearer $AdminSecret" } -ContentType 'application/json' `
                -Body (@{ origin = $tunnelUrl } | ConvertTo-Json -Compress) -TimeoutSec 15 -MaximumRedirection 0
        } catch {
            throw 'Worker origin update failed. Check the Worker URL, secret and TUNNEL_KV binding.'
        }
        if (-not $update.success -or $update.data.origin -ne $tunnelUrl) {
            throw 'Worker did not confirm the new tunnel origin.'
        }

        # KV can briefly serve a cached missing or previous origin.
        $deadline = [DateTime]::UtcNow.AddSeconds(75)
        $workerStatus = 'Failed (check Worker and tunnel logs)'
        while ([DateTime]::UtcNow -lt $deadline -and -not $tunnel.HasExited) {
            if (Test-ApiHealth "$WorkerUrl/api/health") {
                $workerStatus = 'OK (HTTP 200)'
                break
            }
            Start-Sleep -Seconds 2
        }
    }

    Write-Host ''
    Write-Host "Local Backend URL    $localUrl (health: HTTP 200)"
    Write-Host "Quick Tunnel URL     $tunnelUrl"
    if ($WorkerUrl) {
        Write-Host "Fixed Worker API URL $WorkerUrl/api"
    } else {
        Write-Host 'Fixed Worker API URL (not configured)'
    }
    Write-Host "Worker health        $workerStatus"
    Write-Host "Tunnel log           $($tunnelLogs[1])"
    Write-Host 'Press Ctrl+C to stop.'

    while (-not $tunnel.HasExited) {
        if ($backend -and $backend.HasExited) {
            throw "Backend exited. Check $logPrefix-backend.err.log."
        }
        Start-Sleep -Seconds 1
    }
    throw "Quick Tunnel exited. Check $($tunnelLogs[1])."
} catch {
    Write-Host $_.Exception.Message -ForegroundColor Red
    exit 1
} finally {
    foreach ($process in @($tunnel, $backend)) {
        if ($process) {
            Stop-Process -InputObject $process -Force -ErrorAction SilentlyContinue
            $process.Dispose()
        }
    }
}
