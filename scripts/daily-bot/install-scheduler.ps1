[CmdletBinding()]
param(
    [string]$TaskName = 'EVO_Laundry_Daily_Ops_Bot',
    [string[]]$ShiftTimes = @('07:02', '12:00', '12:02', '17:00', '17:02', '22:00'),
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
    $endDateValue = [datetime]::ParseExact($EndDate, 'yyyy-MM-dd', [Globalization.CultureInfo]::InvariantCulture)
}
catch {
    throw "EndDate không hợp lệ: '$EndDate'. Định dạng yêu cầu yyyy-MM-dd."
}
$endBoundary = "{0}T23:59:59" -f $endDateValue.ToString('yyyy-MM-dd')

if ($null -eq $ShiftTimes -or $ShiftTimes.Count -eq 0) {
    throw "ShiftTimes không được rỗng. Ví dụ: @('07:02', '12:00', '12:02', '17:00', '17:02', '22:00')."
}

$actionArguments = '-NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File "{0}"' -f $RunBotPs1
$action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument $actionArguments -WorkingDirectory $RepoRoot

# 6 trigger Daily tách rõ chốt tròn giờ & mở ca sau 2 phút bàn giao:
#   07:02 - mở sẵn Ca Sáng (07:00-12:00) với số dư két đầu ngày
#   12:00 - nạp & chốt Ca Sáng (12:00:00), chừa 2 phút bàn giao
#   12:02 - mở sẵn Ca Chiều (12:00-17:00) nhận đúng két Ca Sáng
#   17:00 - nạp & chốt Ca Chiều (17:00:00), chừa 2 phút bàn giao
#   17:02 - mở sẵn Ca Tối (17:00-22:00) nhận đúng két Ca Chiều
#   22:00 - nạp & chốt Ca Tối (22:00:00) + rút két cuối ngày về 500.000đ
$today = (Get-Date).Date
$triggers = @()
$scheduleLabels = @()

foreach ($shiftTime in $ShiftTimes) {
    $timeOfDay = $null
    try {
        $timeOfDay = [datetime]::ParseExact($shiftTime, 'HH:mm', [Globalization.CultureInfo]::InvariantCulture)
    }
    catch {
        try {
            $timeOfDay = [datetime]::Parse($shiftTime, [Globalization.CultureInfo]::InvariantCulture)
        }
        catch {
            throw "ShiftTimes có giờ không hợp lệ: '$shiftTime'. Định dạng yêu cầu HH:mm."
        }
    }

    $runAt = $today.Add($timeOfDay.TimeOfDay)
    $dailyTrigger = New-ScheduledTaskTrigger -Daily -At $runAt
    $dailyTrigger.EndBoundary = $endBoundary
    $triggers += $dailyTrigger
    $scheduleLabels += $timeOfDay.ToString('HH:mm')
}

# Trigger AtLogOn: khi user đăng nhập, trễ 2 phút, tự nạp bù các ca đã kết thúc
# và mở sẵn ca hiện tại nếu đang trong giờ hoạt động (07:00-22:00).
$logonTrigger = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
$logonTrigger.Delay = 'PT2M'
$logonTrigger.EndBoundary = $endBoundary
$triggers += $logonTrigger

$scheduleText = "{0} + AtLogOn" -f ($scheduleLabels -join ', ')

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
    -Trigger $triggers `
    -Settings $settings `
    -Principal $principal `
    -Description 'EVO Laundry Daily Ops Bot - chốt ca tròn giờ & mở ca mới sau 2 phút: 07:02 (mở Sáng), 12:00 (chốt Sáng), 12:02 (mở Chiều), 17:00 (chốt Chiều), 17:02 (mở Tối), 22:00 (chốt Tối + rút két về 500k); AtLogOn nạp bù + mở ca hiện tại; tự dừng sau 04/01/2027.' `
    -Force | Out-Null

$registeredTask = Get-ScheduledTask -TaskName $TaskName
$taskInfo = Get-ScheduledTaskInfo -TaskName $TaskName

[pscustomobject]@{
    TaskName    = $registeredTask.TaskName
    State       = $registeredTask.State
    Schedule    = $scheduleText
    NextRunTime = $taskInfo.NextRunTime
    LogFile     = $LogPath
} | Format-List
