param(
    [string]$ServerRoot = ""
)

$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $PSScriptRoot
if ([string]::IsNullOrWhiteSpace($ServerRoot)) {
    $ServerRoot = Join-Path $ProjectRoot "server"
}

$Csproj = Join-Path $ProjectRoot "src\Cs2RoutePractice\Cs2RoutePractice.csproj"
$PluginDst = Join-Path $ServerRoot "game\csgo\addons\counterstrikesharp\plugins\Cs2RoutePractice"
$DataSrc = Join-Path $ProjectRoot "data"
$DataDst = Join-Path $PluginDst "data"

# Prefer local .dotnet (if installed via dotnet-install.ps1), then system C:\Program Files\dotnet
$localDotnet = Join-Path $ProjectRoot ".dotnet"
$sysDotnet = "C:\Program Files\dotnet"
if (Test-Path (Join-Path $localDotnet "dotnet.exe")) {
    $env:DOTNET_ROOT = $localDotnet
    $env:Path = "$localDotnet;$env:Path"
} elseif ((Test-Path $sysDotnet) -and ($env:Path -notlike "*$sysDotnet*")) {
    $env:Path = "$sysDotnet;$env:Path"
}

Write-Host "[build] Building Cs2RoutePractice..."
dotnet build $Csproj -c Release
if ($LASTEXITCODE -ne 0) { throw "dotnet build failed" }

$BuildOut = Join-Path $ProjectRoot "src\Cs2RoutePractice\bin\Release\net10.0"
if (-not (Test-Path -LiteralPath $PluginDst)) {
    New-Item -ItemType Directory -Path $PluginDst -Force | Out-Null
}

# Copy plugin DLL and dependencies (do not copy CounterStrikeSharp.API or BotControllerApi)
Get-ChildItem -LiteralPath $BuildOut -File | Where-Object {
    $_.Name -notlike "CounterStrikeSharp.API.*" -and
    $_.Name -notlike "BotControllerApi.*"
} | ForEach-Object {
    Copy-Item -LiteralPath $_.FullName -Destination (Join-Path $PluginDst $_.Name) -Force
}

# Copy default scenario data without overwriting existing user recordings
if (Test-Path -LiteralPath $DataSrc) {
    Get-ChildItem -LiteralPath $DataSrc -Recurse -File | ForEach-Object {
        $rel = $_.FullName.Substring($DataSrc.Length).TrimStart('\')
        $target = Join-Path $DataDst $rel
        $targetDir = Split-Path -Parent $target
        if (-not (Test-Path -LiteralPath $targetDir)) {
            New-Item -ItemType Directory -Path $targetDir -Force | Out-Null
        }
        if (-not (Test-Path -LiteralPath $target)) {
            Copy-Item -LiteralPath $_.FullName -Destination $target
        }
    }
}

Write-Host "[deploy] Deployed to: $PluginDst"
Write-Host "[deploy] If server is running, reload in server console: css_plugins reload Cs2RoutePractice"
