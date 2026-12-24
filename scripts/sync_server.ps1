param(
    [string]$Cs2SourceRoot = "D:\Steam\steamapps\common\Counter-Strike Global Offensive",
    [string]$ServerRoot = ""
)

$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $PSScriptRoot
if ([string]::IsNullOrWhiteSpace($ServerRoot)) {
    $ServerRoot = Join-Path $ProjectRoot "server"
}

$SrcGame = Join-Path $Cs2SourceRoot "game"
$DstGame = Join-Path $ServerRoot "game"

if (-not (Test-Path (Join-Path $SrcGame "bin\win64\cs2.exe"))) {
    throw "CS2 source not found at: $SrcGame"
}

function Ensure-Dir([string]$Path) {
    if (-not (Test-Path -LiteralPath $Path)) {
        New-Item -ItemType Directory -Path $Path -Force | Out-Null
    }
}

function Ensure-Junction([string]$LinkPath, [string]$TargetPath) {
    if (-not (Test-Path -LiteralPath $TargetPath)) { return }
    if (Test-Path -LiteralPath $LinkPath) {
        $item = Get-Item -LiteralPath $LinkPath -Force
        if ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) {
            return
        }
        throw "Path already exists and is not a junction: $LinkPath"
    }
    cmd /c mklink /J "$LinkPath" "$TargetPath" | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "Failed to create junction: $LinkPath -> $TargetPath" }
}

function Sync-HardLink([string]$DstFile, [string]$SrcFile) {
    if (-not (Test-Path -LiteralPath $SrcFile)) { return }
    if (Test-Path -LiteralPath $DstFile) {
        Remove-Item -LiteralPath $DstFile -Force
    }
    New-Item -ItemType HardLink -Path $DstFile -Target $SrcFile -Force | Out-Null
}

Write-Host "[sync] Mirroring CS2 from $SrcGame -> $DstGame (zero-copy links)..."

Ensure-Dir $ServerRoot
Ensure-Dir $DstGame
Ensure-Dir (Join-Path $DstGame "bin")
Ensure-Dir (Join-Path $DstGame "bin\win64")
Ensure-Dir (Join-Path $DstGame "csgo")
Ensure-Dir (Join-Path $DstGame "csgo\bin")
Ensure-Dir (Join-Path $DstGame "csgo\bin\win64")
Ensure-Dir (Join-Path $DstGame "csgo\addons")
Ensure-Dir (Join-Path $DstGame "csgo\cfg")

# Write steam_appid.txt
Set-Content -LiteralPath (Join-Path $ServerRoot "steam_appid.txt") -Value "730" -Encoding Ascii
Set-Content -LiteralPath (Join-Path $DstGame "bin\win64\steam_appid.txt") -Value "730" -Encoding Ascii

# Top-level game junctions
foreach ($dir in @("core", "csgo_core", "csgo_lv", "csgo_imported")) {
    Ensure-Junction (Join-Path $DstGame $dir) (Join-Path $SrcGame $dir)
}

# Hardlink game\bin files (real dirs so cs2.exe resolves local server path cleanly)
Get-ChildItem -LiteralPath (Join-Path $SrcGame "bin") -File | ForEach-Object {
    Sync-HardLink (Join-Path $DstGame "bin\$($_.Name)") $_.FullName
}
Get-ChildItem -LiteralPath (Join-Path $SrcGame "bin\win64") -File | ForEach-Object {
    Sync-HardLink (Join-Path $DstGame "bin\win64\$($_.Name)") $_.FullName
}
Get-ChildItem -LiteralPath (Join-Path $SrcGame "bin\win64") -Directory | ForEach-Object {
    Ensure-Junction (Join-Path $DstGame "bin\win64\$($_.Name)") $_.FullName
}

# Hardlink game\csgo\bin\win64 DLLs
Get-ChildItem -LiteralPath (Join-Path $SrcGame "csgo\bin\win64") -File | ForEach-Object {
    Sync-HardLink (Join-Path $DstGame "csgo\bin\win64\$($_.Name)") $_.FullName
}

# Junction read-only asset directories under game\csgo
foreach ($dir in @("characters", "lighting", "maps", "materials", "panorama", "particles", "resource", "shadercache", "soundevents", "sounds")) {
    Ensure-Junction (Join-Path $DstGame "csgo\$dir") (Join-Path $SrcGame "csgo\$dir")
}

# Hardlink VPKs and essential metadata files under game\csgo
Write-Host "[sync] Linking VPK packs..."
$vpkFiles = Get-ChildItem -LiteralPath (Join-Path $SrcGame "csgo") -File | Where-Object {
    $_.Name -like "pak01_*.vpk" -or
    $_.Name -like "shaders_*.vpk" -or
    $_.Name -in @("steam.inf", "gameinfo_branchspecific.gi", "ServerConfig.vdf")
}
foreach ($f in $vpkFiles) {
    Sync-HardLink (Join-Path $DstGame "csgo\$($f.Name)") $f.FullName
}

# Copy cfg files (do not overwrite existing custom practice_server.cfg)
Write-Host "[sync] Syncing cfg files..."
Get-ChildItem -LiteralPath (Join-Path $SrcGame "csgo\cfg") -File | ForEach-Object {
    $dstCfg = Join-Path $DstGame "csgo\cfg\$($_.Name)"
    if (-not (Test-Path -LiteralPath $dstCfg)) {
        Copy-Item -LiteralPath $_.FullName -Destination $dstCfg
    }
}

# Copy and patch gameinfo.gi in the isolated server directory ONLY
$srcGi = Join-Path $SrcGame "csgo\gameinfo.gi"
$dstGi = Join-Path $DstGame "csgo\gameinfo.gi"
$giContent = Get-Content -LiteralPath $srcGi -Raw
if ($giContent -notmatch "csgo/addons/metamod") {
    $pattern = "(Game_LowViolence\s+csgo_lv[^\r\n]*\r?\n)"
    if ($giContent -match $pattern) {
        $giContent = [regex]::Replace($giContent, $pattern, "`$1`t`t`tGame`tcsgo/addons/metamod`r`n", 1)
    } else {
        throw "Could not find Game_LowViolence csgo_lv anchor in gameinfo.gi"
    }
}
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
[System.IO.File]::WriteAllText($dstGi, $giContent, $utf8NoBom)

Write-Host "[sync] Done! Isolated server synced at: $ServerRoot"
Write-Host "[sync] Original Steam CS2 directory was NOT modified."
