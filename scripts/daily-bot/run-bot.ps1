[CmdletBinding()]
param(
    [string[]]$BotArgs = @()
)

# Wrapper chạy bot EVO Laundry Daily Ops từ Windows Task Scheduler (chạy ngầm, không popup).
$ErrorActionPreference = 'Continue'
$ProgressPreference = 'SilentlyContinue'

[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8

$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$ScriptDir = $PSScriptRoot
$LogDir = Join-Path $ScriptDir 'logs'
$LogPath = Join-Path $LogDir 'scheduler.log'
$BotScript = Join-Path $ScriptDir 'daily-ops-bot.mjs'

if (-not (Test-Path -LiteralPath $LogDir)) {
    New-Item -ItemType Directory -Path $LogDir -Force | Out-Null
}

$Utf8NoBom = New-Object System.Text.UTF8Encoding($false)

function Write-SchedulerLog {
    param([string]$Message)
    $timestamp = Get-Date -Format 'yyyy-MM-dd HH:mm:ss'
    $line = "[$timestamp] $Message"
    [System.IO.File]::AppendAllText($LogPath, $line + [Environment]::NewLine, $Utf8NoBom)
}

Write-SchedulerLog "=== Bắt đầu chạy Daily Ops Bot (BotArgs: $($BotArgs -join ' ')) ==="

$serviceName = 'MSSQL$SQLEXPRESS'
try {
    $sqlService = Get-Service -Name $serviceName -ErrorAction SilentlyContinue
    if ($null -eq $sqlService) {
        Write-SchedulerLog "[CẢNH BÁO] Không tìm thấy dịch vụ SQL Server '$serviceName'."
    }
    elseif ($sqlService.Status -eq 'Stopped') {
        Write-SchedulerLog "[CẢNH BÁO] Dịch vụ '$serviceName' đang dừng (Stopped). Bot có thể không kết nối được CSDL."
        $identity = [Security.Principal.WindowsIdentity]::GetCurrent()
        $principal = New-Object Security.Principal.WindowsPrincipal($identity)
        $isAdmin = $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
        if ($isAdmin) {
            Write-SchedulerLog "Đang thử khởi động dịch vụ '$serviceName'..."
            try {
                Start-Service -Name $serviceName -ErrorAction Stop
                Write-SchedulerLog "Đã khởi động dịch vụ '$serviceName'."
            }
            catch {
                Write-SchedulerLog "[CẢNH BÁO] Không thể khởi động dịch vụ '$serviceName': $($_.Exception.Message)"
            }
        }
        else {
            Write-SchedulerLog "[CẢNH BÁO] Không có quyền Administrator để tự khởi động '$serviceName'; bỏ qua."
        }
    }
    else {
        Write-SchedulerLog "Dịch vụ '$serviceName' đang ở trạng thái: $($sqlService.Status)"
    }
}
catch {
    Write-SchedulerLog "[CẢNH BÁO] Lỗi khi kiểm tra dịch vụ '$serviceName': $($_.Exception.Message)"
}

$nodeExe = $null
try {
    $nodeCommand = Get-Command node -ErrorAction SilentlyContinue
    if ($nodeCommand -and $nodeCommand.Source) {
        $nodeExe = $nodeCommand.Source
    }
}
catch {
    $nodeExe = $null
}

if (-not $nodeExe -and (Test-Path -LiteralPath 'C:\Program Files\nodejs\node.exe')) {
    $nodeExe = 'C:\Program Files\nodejs\node.exe'
}

if (-not $nodeExe) {
    Write-SchedulerLog "[LỖI] Không tìm thấy node.exe (PATH hoặc C:\Program Files\nodejs\node.exe)."
    exit 1
}

if (-not (Test-Path -LiteralPath $BotScript)) {
    Write-SchedulerLog "[LỖI] Không tìm thấy script bot: $BotScript"
    exit 1
}

Write-SchedulerLog "Node: $nodeExe"
Write-SchedulerLog "Bot: $BotScript"
Write-SchedulerLog "WorkingDirectory: $RepoRoot"

$exitCode = 1
Push-Location -LiteralPath $RepoRoot
try {
    $output = @(& $nodeExe $BotScript @BotArgs 2>&1)
    $exitCode = $LASTEXITCODE
    foreach ($line in $output) {
        if ($null -eq $line) { continue }
        $text = $line.ToString()
        [System.IO.File]::AppendAllText($LogPath, $text + [Environment]::NewLine, $Utf8NoBom)
    }
}
catch {
    $exitCode = 1
    Write-SchedulerLog "[LỖI] Không thể thực thi bot: $($_.Exception.Message)"
}
finally {
    Pop-Location
}

Write-SchedulerLog "=== Kết thúc Daily Ops Bot (ExitCode: $exitCode) ==="
exit $exitCode
