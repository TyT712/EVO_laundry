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

while ((Get-Date) -lt $endDateValue) {
    try {
        # Đợi có kết nối mạng ra Cloudflare trước khi khởi động tunnel
        $online = Test-NetConnection -ComputerName '1.1.1.1' -Port 443 -InformationLevel Quiet -WarningAction SilentlyContinue
        if (-not $online) {
            Write-Log "Network unavailable; retrying in ${RestartDelaySeconds}s..."
            Start-Sleep -Seconds $RestartDelaySeconds
            continue
        }

        Write-Log "Launching start_demo_tunnel.ps1..."
        & powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File $launcher -BackendPort $BackendPort 2>&1 |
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
