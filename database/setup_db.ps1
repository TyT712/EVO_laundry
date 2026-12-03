param(
    [string]$ServerInstance = ".\SQLEXPRESS"
)

$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$sqlFiles = @(
    "01_create_database_and_tables.sql",
    "02_functions.sql",
    "03_views.sql",
    "04_triggers.sql",
    "05_stored_procedures.sql",
    "06_security_roles.sql",
    "07_seed_data.sql"
)

Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host " KHOI TAO HE CO SO DU LIEU EVO_Laundry TREN $ServerInstance" -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan

foreach ($fileName in $sqlFiles) {
    $fullPath = Join-Path $scriptDir $fileName
    Write-Host "-> Dang chay $fileName ..." -ForegroundColor Yellow

    if ($fileName -match "^01_") {
        & sqlcmd -S $ServerInstance -E -C -I -b -t 0 -f 65001 -d master -i $fullPath
    } else {
        & sqlcmd -S $ServerInstance -E -C -I -b -t 0 -f 65001 -d EVO_Laundry -i $fullPath
    }

    if ($LASTEXITCODE -ne 0) {
        Write-Error "That bai khi chay file $fileName (Exit code: $LASTEXITCODE)"
        exit $LASTEXITCODE
    }
}

Write-Host "`n[HOAN TAT] CSDL EVO_Laundry da san sang tren $ServerInstance!" -ForegroundColor Green
