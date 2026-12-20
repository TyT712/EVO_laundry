[CmdletBinding()]
param(
    [string]$TaskName = 'EVO_Laundry_Daily_Ops_Bot',
    [string]$RunTime = '22:15',
    [string]$EndDate = '2027-01-05'
)

$ErrorActionPreference = 'Stop'

[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8

$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$RunBotPs1 = (Resolve-Path (Join-Path $PSScriptRoot 'run-bot.ps1')).Path
$LogPath = Join-Path $PSScriptRoot 'logs\scheduler.log'

if (-not (Get-Command Register-ScheduledTask -ErrorAction SilentlyContinue)) {
    throw "Không tìm thấy module ScheduledTasks. Cần chạy trên Windows có Task Scheduler."
}

try {
    $timeOfDay = [datetime]::ParseExact($RunTime, 'HH:mm', [Globalization.CultureInfo]::InvariantCulture)
}
catch {
    $timeOfDay = [datetime]::Parse($RunTime, [Globalization.CultureInfo]::InvariantCulture)
}
$runAt = (Get-Date).Date.Add($timeOfDay.TimeOfDay)

try {
    $endDateValue = [datetime]::ParseExact($EndDate, 'yyyy-MM-dd', [Globalization.CultureInfo]::InvariantCulture)
}
catch {
    throw "EndDate không hợp lệ: '$EndDate'. Định dạng yêu cầu yyyy-MM-dd."
}
$endBoundary = "{0}T23:59:59" -f $endDateValue.ToString('yyyy-MM-dd')

$actionArguments = '-NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File "{0}"' -f $RunBotPs1
$action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument $actionArguments -WorkingDirectory $RepoRoot

# Trigger 1: chạy hằng ngày lúc $RunTime, tự hết hạn sau ngày EndDate.
$dailyTrigger = New-ScheduledTaskTrigger -Daily -At $runAt
$dailyTrigger.EndBoundary = $endBoundary

# Trigger 2: khi user đăng nhập, trễ 2 phút, tự nạp bù các ngày bị lỡ (bot idempotent).
$logonTrigger = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
$logonTrigger.Delay = 'PT2M'
$logonTrigger.EndBoundary = $endBoundary

$settings = New-ScheduledTaskSettingsSet `
    -StartWhenAvailable `
    -AllowStartIfOnBatteries `
    -DontStopIfGoingOnBatteries `
    -ExecutionTimeLimit (New-TimeSpan -Minutes 15) `
    -MultipleInstances IgnoreNew

$principal = New-ScheduledTaskPrincipal -UserId $env:USERNAME -LogonType Interactive -RunLevel Limited

$existingTask = Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
if ($null -ne $existingTask) {
    Write-Host "Đang gỡ task cũ '$TaskName'..."
    Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false
}

Register-ScheduledTask `
    -TaskName $TaskName `
    -Action $action `
    -Trigger @($dailyTrigger, $logonTrigger) `
    -Settings $settings `
    -Principal $principal `
    -Description 'EVO Laundry Daily Ops Bot - chay hang ngay luc 22:15, tu nap bu khi dang nhap, tu dung sau 04/01/2027.' `
    -Force | Out-Null

$registeredTask = Get-ScheduledTask -TaskName $TaskName
$taskInfo = Get-ScheduledTaskInfo -TaskName $TaskName

[pscustomobject]@{
    TaskName    = $registeredTask.TaskName
    State       = $registeredTask.State
    NextRunTime = $taskInfo.NextRunTime
    LogFile     = $LogPath
} | Format-List
