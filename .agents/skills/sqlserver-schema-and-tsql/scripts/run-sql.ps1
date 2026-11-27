param(
    [string]$ServerInstance = ".\SQLEXPRESS",
    [string]$Database = "EVO_Laundry",
    [string]$File = "",
    [string]$Query = ""
)

$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

if (-not $File -and -not $Query) {
    Write-Error "Vui long truyen tham so -File <duong_dan_sql> hoac -Query <cau_truy_van>."
    exit 1
}

$argsList = @("-S", $ServerInstance, "-E", "-C", "-I", "-b", "-f", "65001")

if ($File) {
    if (-not (Test-Path $File)) {
        Write-Error "Khong tim thay file SQL: $File"
        exit 1
    }
    # Neu file la 01_create_database_and_tables.sql thi ket noi vao master truoc
    if ($File -match "01_create_database") {
        $argsList += @("-d", "master", "-i", $File)
    } else {
        $argsList += @("-d", $Database, "-i", $File)
    }
} else {
    $argsList += @("-d", $Database, "-W", "-Q", $Query)
}

& sqlcmd @argsList
if ($LASTEXITCODE -ne 0) {
    Write-Error "Lenh sqlcmd that bai voi ma loi $LASTEXITCODE"
    exit $LASTEXITCODE
}
