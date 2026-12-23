[CmdletBinding()]
param(
    [string]$TaskName = 'EVO_Laundry_Backend_Tunnel'
)

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$existing = Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
if ($existing) {
    Stop-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
    Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false
    Write-Host "[OK] Da go Scheduled Task '$TaskName'." -ForegroundColor Green
} else {
    Write-Host "[INFO] Khong tim thay Scheduled Task '$TaskName'." -ForegroundColor Yellow
}

# Dung tien trinh cloudflared dang chay quick tunnel neu con ton tai
Get-Process -Name 'cloudflared' -ErrorAction SilentlyContinue | ForEach-Object {
    Stop-Process -Id $_.Id -Force -ErrorAction SilentlyContinue
    Write-Host "[OK] Da dung tien trinh cloudflared (PID $($_.Id))." -ForegroundColor Green
}
