param(
    [switch]$OpenBrowser
)

$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$rootDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$backendDir = Join-Path $rootDir "backend"
$frontendDir = Join-Path $rootDir "frontend"

Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host " KHOI CHAY HE THONG EVO LAUNDRY (BACKEND + FRONTEND)" -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan

if (-not (Test-Path (Join-Path $backendDir "node_modules"))) {
    Write-Host "-> Chua thay backend\node_modules, dang cai dat dependencies..." -ForegroundColor Yellow
    Push-Location $backendDir
    & npm.cmd install
    Pop-Location
}

if (-not (Test-Path (Join-Path $frontendDir "node_modules"))) {
    Write-Host "-> Chua thay frontend\node_modules, dang cai dat dependencies..." -ForegroundColor Yellow
    Push-Location $frontendDir
    & npm.cmd install
    Pop-Location
}

$backendCmd = "`$Host.UI.RawUI.WindowTitle = 'EVO Laundry - Backend (Port 5000)'; Set-Location -LiteralPath '$backendDir'; Write-Host 'Starting EVO Laundry Backend API on http://localhost:5000 ...' -ForegroundColor Green; npm.cmd run dev"
$frontendCmd = "`$Host.UI.RawUI.WindowTitle = 'EVO Laundry - Frontend (Port 5173)'; Set-Location -LiteralPath '$frontendDir'; Write-Host 'Starting EVO Laundry Frontend Vite on http://localhost:5173 ...' -ForegroundColor Cyan; npm.cmd run dev"

Write-Host "-> Dang mo cua so Backend (http://localhost:5000)..." -ForegroundColor Green
Start-Process powershell -ArgumentList @("-NoExit", "-ExecutionPolicy", "Bypass", "-Command", $backendCmd) | Out-Null

Write-Host "-> Dang mo cua so Frontend (http://localhost:5173)..." -ForegroundColor Cyan
Start-Process powershell -ArgumentList @("-NoExit", "-ExecutionPolicy", "Bypass", "-Command", $frontendCmd) | Out-Null

Write-Host "`n[SAN SANG] He thong dang khoi dong:" -ForegroundColor Green
Write-Host "  - Frontend POS/Web : http://localhost:5173" -ForegroundColor White
Write-Host "  - Backend REST API : http://localhost:5000/api/health" -ForegroundColor White
Write-Host "  - Tai khoan demo   : chutiem / nvquay01 / shipper01 (Mat khau: 123456)" -ForegroundColor Yellow

if ($OpenBrowser) {
    Start-Sleep -Seconds 3
    Start-Process "http://localhost:5173"
}
