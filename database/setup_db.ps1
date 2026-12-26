param(
    [string]$ServerInstance = ".\SQLEXPRESS",
    [string]$DatabaseName = "EVO_Laundry",
    [switch]$SkipSeed,
    [switch]$ApplyObjectsOnly,
    [switch]$Migrate,
    [switch]$RunVerification,
    [switch]$Force
)

$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

if ($DatabaseName -notmatch '^[A-Za-z0-9_]+$') {
    Write-Error "Ten CSDL khong hop le ('$DatabaseName'). Chi cho phep chu cai, chu so va dau gach duoi (_)."
    exit 1
}

# Bao ve CSDL chinh EVO_Laundry khoi thao tac xoa/tao lai ngoai y muon
if ($DatabaseName -eq "EVO_Laundry" -and -not $ApplyObjectsOnly -and -not $Migrate -and -not $Force) {
    Write-Host "[AN TOAN] Script chuan bi XOA va TAO LAI CSDL chinh 'EVO_Laundry' (29 bang BCNF) tren $ServerInstance." -ForegroundColor Yellow
    Write-Host "  - De khoi tao moi CSDL chinh:      .\database\setup_db.ps1 -Force" -ForegroundColor Gray
    Write-Host "  - De cap nhat Function/View/SP:    .\database\setup_db.ps1 -ApplyObjectsOnly" -ForegroundColor Gray
    Write-Host "  - De tao CSDL test co lap:         .\database\setup_db.ps1 -DatabaseName EVO_Laundry_29_Test -RunVerification" -ForegroundColor Cyan
    exit 2
}

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path

$sqlFiles = if ($ApplyObjectsOnly -or $Migrate) {
    @(
        "02_functions.sql",
        "03_views.sql",
        "04_triggers.sql",
        "05_stored_procedures.sql",
        "06_security_roles.sql"
    )
} else {
    $list = @(
        "01_create_database_and_tables.sql",
        "02_functions.sql",
        "03_views.sql",
        "04_triggers.sql",
        "05_stored_procedures.sql",
        "06_security_roles.sql"
    )
    if (-not $SkipSeed) {
        $list += "07_seed_data.sql"
    }
    $list
}

if ($Migrate) {
    $sqlFiles = @("migrations/role_flows_26_to_29.sql", "migrations/20261227_read_perf_indexes.sql") + $sqlFiles
}

if ($RunVerification) {
    $sqlFiles += "test_verification.sql"
    $sqlFiles += "test_bcnf.sql"
}

$tempDir = $null
if ($DatabaseName -ne "EVO_Laundry") {
    $tempDir = Join-Path ([System.IO.Path]::GetTempPath()) ("evo_sql_" + [System.Guid]::NewGuid().ToString("N"))
    New-Item -ItemType Directory -Path $tempDir -Force | Out-Null
}

function Resolve-SqlFile([string]$sourcePath, [string]$fileName) {
    if ($DatabaseName -eq "EVO_Laundry") {
        return $sourcePath
    }
    $content = [System.IO.File]::ReadAllText($sourcePath, [System.Text.Encoding]::UTF8)
    $rewritten = $content.Replace("EVO_Laundry", $DatabaseName)
    $safeName = $fileName -replace '[\\/]', '_'
    $destPath = Join-Path $tempDir $safeName
    $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
    [System.IO.File]::WriteAllText($destPath, $rewritten, $utf8NoBom)
    return $destPath
}

try {
    Write-Host "==========================================================" -ForegroundColor Cyan
    $modeLabel = if ($ApplyObjectsOnly -or $Migrate) { "CAP NHAT DOI TUONG T-SQL (29 BANG)" } else { "KHOI TAO HE CO SO DU LIEU 29 BANG BCNF" }
    Write-Host " $modeLabel [$DatabaseName] TREN $ServerInstance" -ForegroundColor Cyan
    Write-Host "==========================================================" -ForegroundColor Cyan

    foreach ($fileName in $sqlFiles) {
        $sourcePath = Join-Path $scriptDir $fileName
        if (-not (Test-Path $sourcePath)) {
            throw "Khong tim thay file SQL: $sourcePath"
        }
        $execPath = Resolve-SqlFile -sourcePath $sourcePath -fileName $fileName
        Write-Host "-> Dang chay $fileName tren [$DatabaseName] ..." -ForegroundColor Yellow

        if ($fileName -match "^01_") {
            & sqlcmd -S $ServerInstance -E -C -I -b -t 0 -f 65001 -d master -i $execPath
        } else {
            & sqlcmd -S $ServerInstance -E -C -I -b -t 0 -f 65001 -d $DatabaseName -i $execPath
        }

        if ($LASTEXITCODE -ne 0) {
            throw "Loi khi chay $fileName (Exit code: $LASTEXITCODE)"
        }
    }

    Write-Host "==========================================================" -ForegroundColor Green
    Write-Host " HOAN TAT! CSDL [$DatabaseName] (29 bang BCNF) da san sang." -ForegroundColor Green
    Write-Host "==========================================================" -ForegroundColor Green
}
finally {
    if ($tempDir -and (Test-Path $tempDir)) {
        Remove-Item -Path $tempDir -Recurse -Force -ErrorAction SilentlyContinue
    }
}
