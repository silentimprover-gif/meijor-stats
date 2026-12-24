param(
    [string]$Cs2SourceRoot = "D:\Steam\steamapps\common\Counter-Strike Global Offensive",
    [string]$ServerRoot = ""
)

$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $PSScriptRoot
if ([string]::IsNullOrWhiteSpace($ServerRoot)) {
    $ServerRoot = Join-Path $ProjectRoot "server"
}

$DownloadsDir = Join-Path $ProjectRoot "downloads"
$DstCsgo = Join-Path $ServerRoot "game\csgo"

if (-not (Test-Path -LiteralPath $DownloadsDir)) {
    New-Item -ItemType Directory -Path $DownloadsDir -Force | Out-Null
}

# 1. Sync isolated server skeleton
& (Join-Path $PSScriptRoot "sync_server.ps1") -Cs2SourceRoot $Cs2SourceRoot -ServerRoot $ServerRoot

function Download-IfMissing([string]$Url, [string]$OutFile) {
    if (Test-Path -LiteralPath $OutFile) {
        Write-Host "[download] Cached: $OutFile"
        return
    }
    Write-Host "[download] Fetching $Url ..."
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
    Invoke-WebRequest -Uri $Url -OutFile $OutFile -UseBasicParsing
}

function Extract-ZipMerge([string]$ZipPath, [string]$DestDir) {
    Write-Host "[extract] $ZipPath -> $DestDir"
    Expand-Archive -LiteralPath $ZipPath -DestinationPath $DestDir -Force
}

# 2. Download Metamod:Source 2.x Windows
$mmLatestName = "mmsource-2.0.0-git1494-windows.zip"
try {
    $detected = (Invoke-RestMethod -Uri "https://mms.alliedmods.net/mmsdrop/2.0/mmsource-latest-windows" -TimeoutSec 10).Trim()
    if ($detected -like "mmsource-*.zip") { $mmLatestName = $detected }
} catch {}
$mmUrl = "https://mms.alliedmods.net/mmsdrop/2.0/$mmLatestName"
$mmZip = Join-Path $DownloadsDir $mmLatestName
Download-IfMissing $mmUrl $mmZip
Extract-ZipMerge $mmZip $DstCsgo

# 3. Download CounterStrikeSharp (Windows with-runtime, pinned v1.0.381 to avoid GitHub API rate limits)
$cssName = "counterstrikesharp-with-runtime-windows-1.0.381.zip"
$cssUrl = "https://github.com/roflmuffin/CounterStrikeSharp/releases/download/v1.0.381/$cssName"
$cssZip = Join-Path $DownloadsDir $cssName
Download-IfMissing $cssUrl $cssZip
Extract-ZipMerge $cssZip $DstCsgo

# 4. Download CS2-Bot-Controller (MM Windows + CSS API, pinned v0.10.3)
$bcMmName = "BotController-MM-windows-0.10.3.zip"
$bcApiName = "BotController-CSS-API-0.10.3.zip"
$bcMmUrl = "https://github.com/XBribo/CS2-Bot-Controller/releases/download/v0.10.3/$bcMmName"
$bcApiUrl = "https://github.com/XBribo/CS2-Bot-Controller/releases/download/v0.10.3/$bcApiName"

$bcMmZip = Join-Path $DownloadsDir $bcMmName
$bcApiZip = Join-Path $DownloadsDir $bcApiName
Download-IfMissing $bcMmUrl $bcMmZip
Download-IfMissing $bcApiUrl $bcApiZip

Extract-ZipMerge $bcMmZip $DstCsgo
Extract-ZipMerge $bcApiZip $DstCsgo

# Also extract BotControllerApi.dll to libs/ for C# project reference
$LibsDir = Join-Path $ProjectRoot "libs"
if (-not (Test-Path -LiteralPath $LibsDir)) {
    New-Item -ItemType Directory -Path $LibsDir -Force | Out-Null
}
$foundApiDll = Get-ChildItem -LiteralPath (Join-Path $DstCsgo "addons\counterstrikesharp") -Filter "BotControllerApi.dll" -Recurse | Select-Object -First 1
if ($foundApiDll) {
    Copy-Item -LiteralPath $foundApiDll.FullName -Destination (Join-Path $LibsDir "BotControllerApi.dll") -Force
    Write-Host "[libs] Copied BotControllerApi.dll to $LibsDir"
}

$foundCssApiDll = Get-ChildItem -LiteralPath (Join-Path $DstCsgo "addons\counterstrikesharp\api") -Filter "CounterStrikeSharp.API.dll" -Recurse | Select-Object -First 1
if ($foundCssApiDll) {
    Copy-Item -LiteralPath $foundCssApiDll.FullName -Destination (Join-Path $LibsDir "CounterStrikeSharp.API.dll") -Force
    Write-Host "[libs] Copied CounterStrikeSharp.API.dll to $LibsDir"
}

# 5. Write practice_server.cfg
$pracCfg = @"
// CS2 Route Practice Local Server Config
hostname "CS2 Route Practice (Local)"
sv_lan 1
sv_cheats 1
mp_warmup_end
mp_limitteams 0
mp_autoteambalance 0
mp_autokick 0
mp_roundtime 60
mp_roundtime_defuse 60
mp_freezetime 0
mp_maxmoney 60000
mp_startmoney 60000
mp_buytime 9999
mp_buy_anywhere 1
mp_respawn_on_death_ct 0
mp_respawn_on_death_t 0
sv_infinite_ammo 2
ammo_grenade_limit_total 6
sv_grenade_trajectory_prac_pipreview 1
sv_grenade_trajectory_prac_trailtime 6
bot_quota 10
bot_quota_mode normal
bot_chatter off
bot_join_after_player 0
bot_stop 1
mp_ignore_round_win_conditions 1
mp_restartgame 1
"@
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
[System.IO.File]::WriteAllText((Join-Path $DstCsgo "cfg\practice_server.cfg"), $pracCfg, $utf8NoBom)

Write-Host "[setup] Local CS2 practice server ready!"
