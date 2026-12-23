[CmdletBinding()]
param(
    [string]$TaskName = 'EVO_Laundry_Backend_Tunnel',
    [int]$BackendPort = 5000,
    [string]$EndDate = '2027-01-05'
)

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

if (-not (Get-Command Register-ScheduledTask -ErrorAction SilentlyContinue)) {
    throw 'Khong tim thay module ScheduledTasks.'
}

$cloudflared = Get-Command cloudflared -CommandType Application -ErrorAction SilentlyContinue
$cloudflaredPath = if ($cloudflared) { $cloudflared.Source } else {
    @("$env:ProgramFiles\cloudflared\cloudflared.exe", "${env:ProgramFiles(x86)}\cloudflared\cloudflared.exe") |
        Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
}
if (-not $cloudflaredPath) {
    throw 'Chua cai cloudflared. Chay truoc: winget install --id Cloudflare.cloudflared -e'
}

$envFile = Join-Path $PSScriptRoot '.env.deploy'
if (-not (Test-Path -LiteralPath $envFile)) {
    Write-Warning "Chua thay $envFile. Hay copy tu .env.deploy.example va dien WORKER_URL + PROXY_ADMIN_SECRET de tu dong cap nhat Worker."
}

$endDateValue = [datetime]::ParseExact($EndDate, 'yyyy-MM-dd', [Globalization.CultureInfo]::InvariantCulture)
$endBoundary = "{0}T23:59:59" -f $endDateValue.ToString('yyyy-MM-dd')

$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$supervisorPs1 = (Resolve-Path (Join-Path $PSScriptRoot 'run-autostart-service.ps1')).Path
$args = '-NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File "{0}" -BackendPort {1} -EndDate {2}' -f $supervisorPs1, $BackendPort, $EndDate

$action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument $args -WorkingDirectory $repoRoot
$trigger = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
$trigger.Delay = 'PT30S'
$trigger.EndBoundary = $endBoundary

$settings = New-ScheduledTaskSettingsSet `
    -StartWhenAvailable `
    -AllowStartIfOnBatteries `
    -DontStopIfGoingOnBatteries `
    -ExecutionTimeLimit ([TimeSpan]::Zero) `
    -RestartCount 3 `
    -RestartInterval (New-TimeSpan -Minutes 1) `
    -MultipleInstances IgnoreNew
$settings.Priority = 5

$principal = New-ScheduledTaskPrincipal -UserId $env:USERNAME -LogonType Interactive -RunLevel Limited

$existing = Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
if ($existing) {
    Stop-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
    Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false
}

Register-ScheduledTask `
    -TaskName $TaskName `
    -Action $action `
    -Trigger $trigger `
    -Settings $settings `
    -Principal $principal `
    -Description "Tu dong chay EVO Laundry Backend API + Cloudflare Quick Tunnel khi dang nhap Windows (tu dung sau $EndDate)." | Out-Null

Write-Host "[OK] Da cai dat Task '$TaskName' (AtLogOn +30s, tu dong het han sau $EndDate)." -ForegroundColor Green
Write-Host "     - Chay thu ngay: Start-ScheduledTask -TaskName '$TaskName'" -ForegroundColor Cyan
Write-Host "     - Xem log:       Get-Content .\scripts\deploy\logs\autostart.log -Tail 30" -ForegroundColor Gray
Write-Host "     - Go sach sau 5/1: .\scripts\deploy\uninstall-autostart.ps1" -ForegroundColor Gray
