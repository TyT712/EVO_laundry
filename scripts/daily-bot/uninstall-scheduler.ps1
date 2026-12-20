[CmdletBinding()]
param(
    [string]$TaskName = 'EVO_Laundry_Daily_Ops_Bot'
)

$ErrorActionPreference = 'Stop'

[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8

$existingTask = Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
if ($null -eq $existingTask) {
    Write-Host "Không tìm thấy task '$TaskName' — không có gì để gỡ."
    exit 0
}

Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false
Write-Host "Đã gỡ task '$TaskName' khỏi Windows Task Scheduler."
