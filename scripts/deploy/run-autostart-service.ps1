[CmdletBinding()]
param(
    [int]$BackendPort = 5000,
    [string]$EndDate = '2027-01-05',
    [int]$RestartDelaySeconds = 15
)

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$logDir = Join-Path $PSScriptRoot 'logs'
New-Item -ItemType Directory -Path $logDir -Force | Out-Null
$logFile = Join-Path $logDir 'autostart.log'
$launcher = Join-Path $PSScriptRoot 'start_demo_tunnel.ps1'

function Write-Log([string]$Message) {
    $ts = (Get-Date).ToString('yyyy-MM-dd HH:mm:ss')
    Add-Content -LiteralPath $logFile -Value "[$ts] $Message" -Encoding UTF8
}

$endDateValue = [datetime]::ParseExact($EndDate, 'yyyy-MM-dd', [Globalization.CultureInfo]::InvariantCulture).Date.AddDays(1)

Write-Log "Auto-start supervisor started (BackendPort=$BackendPort, EndDate=$EndDate)."

# Đợi dịch vụ SQL Server Express sẵn sàng tối đa 60 giây sau khi mở máy
$sqlDeadline = [DateTime]::UtcNow.AddSeconds(60)
while ([DateTime]::UtcNow -lt $sqlDeadline) {
    $svc = Get-Service -Name 'MSSQL$SQLEXPRESS' -ErrorAction SilentlyContinue
    if ($svc -and $svc.Status -eq 'Running') {
        break
    }
    Start-Sleep -Seconds 2
}

function Test-InternetReady {
    $tcp = New-Object System.Net.Sockets.TcpClient
    try {
        $iar = $tcp.BeginConnect('1.1.1.1', 443, $null, $null)
        if ($iar.AsyncWaitHandle.WaitOne(3000, $false) -and $tcp.Connected) {
            $tcp.EndConnect($iar)
            return $true
        }
        return $false
    } catch {
        return $false
    } finally {
        $tcp.Close()
    }
}

while ((Get-Date) -lt $endDateValue) {
    try {
        if (-not (Test-InternetReady)) {
            Write-Log "Network unavailable; retrying in ${RestartDelaySeconds}s..."
            Start-Sleep -Seconds $RestartDelaySeconds
            continue
        }

        Write-Log "Launching start_demo_tunnel.ps1..."
        & powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File $launcher -BackendPort $BackendPort *>&1 |
            ForEach-Object { Write-Log ([string]$_) }
        Write-Log "start_demo_tunnel.ps1 exited with code $LASTEXITCODE."
    } catch {
        Write-Log ("Supervisor error: " + $_.Exception.Message)
    }

    if ((Get-Date) -ge $endDateValue) {
        break
    }
    Write-Log "Restarting backend/tunnel supervisor in ${RestartDelaySeconds}s..."
    Start-Sleep -Seconds $RestartDelaySeconds
}

Write-Log "Reached EndDate ($EndDate). Auto-start supervisor stopping cleanly."
