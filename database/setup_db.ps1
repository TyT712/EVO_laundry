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

$isInPlaceUpgrade = $ApplyObjectsOnly -or $Migrate

# R15: Bao ve CSDL chinh EVO_Laundry khoi thao tac xoa/tao lai ngoai y muon
if ($DatabaseName -eq "EVO_Laundry" -and -not $isInPlaceUpgrade -and -not $Force) {
    Write-Host "[AN TOAN] Script chuan bi XOA va TAO LAI CSDL chinh 'EVO_Laundry' tren $ServerInstance." -ForegroundColor Yellow
    Write-Host "  - De khoi tao moi CSDL chinh:      .\database\setup_db.ps1 -Force" -ForegroundColor Gray
    Write-Host "  - De nang cap CSDL hien huu:       .\database\setup_db.ps1 -Migrate" -ForegroundColor Gray
    Write-Host "  - De cap nhat View/Trigger/SP:     .\database\setup_db.ps1 -ApplyObjectsOnly" -ForegroundColor Gray
    Write-Host "  - De tao CSDL test co lap (R15):   .\database\setup_db.ps1 -DatabaseName EVO_Laundry_Test -RunVerification" -ForegroundColor Cyan
    exit 2
}

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$migrationsDir = Join-Path $scriptDir "migrations"
$migrationFiles = @()
if (Test-Path $migrationsDir) {
    $migrationFiles = Get-ChildItem -Path $migrationsDir -Filter "V*.sql" -File |
        Sort-Object Name |
        ForEach-Object { Join-Path "migrations" $_.Name }
}

$sqlFiles = if ($isInPlaceUpgrade) {
    $list = @()
    $list += $migrationFiles
    $list += @(
        "02_functions.sql",
        "03_views.sql",
        "04_triggers.sql",
        "05_stored_procedures.sql",
        "06_security_roles.sql"
    )
    $list
} else {
    $list = @("01_create_database_and_tables.sql")
    $list += $migrationFiles
    $list += @(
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
    $modeLabel = if ($Migrate) { "NANG CAP MIGRATION & DOI TUONG T-SQL" } elseif ($ApplyObjectsOnly) { "CAP NHAT MIGRATION & DOI TUONG T-SQL" } else { "KHOI TAO HE CO SO DU LIEU" }
    Write-Host " $modeLabel [$DatabaseName] TREN $ServerInstance" -ForegroundColor Cyan
    Write-Host "==========================================================" -ForegroundColor Cyan

    foreach ($fileName in $sqlFiles) {
        if ($fileName -match '^migrations[\\/](V[0-9]+)__') {
            $migrationVersion = $Matches[1]
            $migrationQuery = "SET NOCOUNT ON; IF OBJECT_ID(N'dbo.LICHSUMIGRATION', N'U') IS NULL SELECT 0; ELSE EXEC sys.sp_executesql N'SELECT COUNT(*) FROM dbo.LICHSUMIGRATION WHERE PhienBan = @version', N'@version varchar(20)', @version = '$migrationVersion';"
            $migrationResult = & sqlcmd -S $ServerInstance -E -C -I -b -t 0 -f 65001 -d $DatabaseName -h -1 -W -Q $migrationQuery
            if ($LASTEXITCODE -ne 0) {
                throw "Khong doc duoc lich su migration $migrationVersion (Exit code: $LASTEXITCODE)"
            }
            $appliedCount = 0
            if (-not [int]::TryParse(($migrationResult -join '').Trim(), [ref]$appliedCount)) {
                throw "Ket qua lich su migration $migrationVersion khong hop le."
            }
            if ($appliedCount -gt 0) {
                Write-Host "-> Bo qua $fileName (da ap dung)." -ForegroundColor Gray
                continue
            }
        }
        $sourcePath = Join-Path $scriptDir $fileName
        $execPath = Resolve-SqlFile -sourcePath $sourcePath -fileName $fileName
        Write-Host "-> Dang chay $fileName tren [$DatabaseName] ..." -ForegroundColor Yellow

        if ($fileName -match "^01_") {
            & sqlcmd -S $ServerInstance -E -C -I -b -t 0 -f 65001 -d master -i $execPath
        } else {
            & sqlcmd -S $ServerInstance -E -C -I -b -t 0 -f 65001 -d $DatabaseName -i $execPath
        }

        if ($LASTEXITCODE -ne 0) {
            Write-Error "That bai khi chay file $fileName (Exit code: $LASTEXITCODE)"
            exit $LASTEXITCODE
        }
    }

    Write-Host "`n[HOAN TAT] CSDL [$DatabaseName] da san sang tren $ServerInstance!" -ForegroundColor Green
} finally {
    if ($tempDir -and (Test-Path -LiteralPath $tempDir)) {
        $tempRootPath = [System.IO.Path]::GetFullPath([System.IO.Path]::GetTempPath()).TrimEnd('\', '/')
        $resolvedTempPath = (Resolve-Path -LiteralPath $tempDir).ProviderPath
        $resolvedTempPath = [System.IO.Path]::GetFullPath($resolvedTempPath)
        if (-not $resolvedTempPath.StartsWith($tempRootPath + [System.IO.Path]::DirectorySeparatorChar, [System.StringComparison]::OrdinalIgnoreCase)) {
            throw "Tu choi xoa thu muc nam ngoai thu muc tam: $resolvedTempPath"
        }
        Remove-Item -LiteralPath $resolvedTempPath -Recurse -Force -ErrorAction SilentlyContinue
    }
}
