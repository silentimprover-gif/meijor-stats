param(
    [string]$Map = "de_inferno",
    [int]$Port = 27015,
    [string]$ServerRoot = ""
)

$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $PSScriptRoot

# Metamod:Source on Windows cannot load DLLs from paths containing non-ASCII characters (e.g. Chinese folder names).
# Map a temporary ASCII virtual drive via subst when needed so all files stay inside the workspace cleanly.
$useSubst = $false
$substDrive = ""

if ([string]::IsNullOrWhiteSpace($ServerRoot)) {
    if ($ProjectRoot -match "[^\x00-\x7F]") {
        $freeLetter = @("S","T","U","V","W","X","Y","Z","R","Q","P") | Where-Object { -not (Test-Path "${_}:\") } | Select-Object -First 1
        if (-not $freeLetter) {
            throw "No free drive letter available for ASCII path mapping."
        }
        $substDrive = "${freeLetter}:"
        subst $substDrive $ProjectRoot
        if ($LASTEXITCODE -ne 0) {
            throw "Failed to map virtual drive $substDrive -> $ProjectRoot"
        }
        $useSubst = $true
        $ServerRoot = "$substDrive\server"
        Write-Host "[server] Mapped ASCII virtual drive $substDrive -> $ProjectRoot (keeps Metamod/CSS working cleanly)"
    } else {
        $ServerRoot = Join-Path $ProjectRoot "server"
    }
}

$Cs2Exe = Join-Path $ServerRoot "game\bin\win64\cs2.exe"
if (-not (Test-Path -LiteralPath $Cs2Exe)) {
    if ($useSubst) { subst $substDrive /D | Out-Null }
    throw "Server cs2.exe not found at: $Cs2Exe. Run setup_local_server.ps1 first."
}

$ArgsList = @(
    "-dedicated",
    "-insecure",
    "-console",
    "-usercon",
    "-port", "$Port",
    "+game_type", "0",
    "+game_mode", "1",
    "+sv_lan", "1",
    "+map", "$Map",
    "+exec", "practice_server.cfg"
)

Write-Host "===================================================="
Write-Host "  CS2 Route Practice Local Dedicated Server"
Write-Host "  Map: $Map | Port: $Port"
Write-Host "  Connect in CS2 console: connect 127.0.0.1:$Port"
Write-Host "  Close this window or type 'quit' to stop server."
Write-Host "===================================================="
Write-Host ""

try {
    Push-Location (Join-Path $ServerRoot "game\bin\win64")
    & $Cs2Exe @ArgsList
} finally {
    Pop-Location -ErrorAction SilentlyContinue
    if ($useSubst) {
        subst $substDrive /D | Out-Null
        Write-Host "[server] Cleaned up temporary drive mapping $substDrive"
    }
}
