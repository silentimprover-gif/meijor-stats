param(
    [int]$Port = 8088,
    [switch]$SkipBuild,
    [switch]$NoBrowser
)

$ErrorActionPreference = "Stop"
$RootDir = Split-Path -Parent $PSScriptRoot
$Builder = Join-Path $RootDir "tools\site_builder\build_site_data.py"
$Server  = Join-Path $RootDir "tools\site_builder\serve_site.py"
$WebDir  = Join-Path $RootDir "web"
$DemoDir = Join-Path $RootDir "demo\妹2"

$PythonExe = "python"
foreach ($cand in @(
    (Join-Path $env:LOCALAPPDATA "Programs\Python\Python314\python.exe"),
    (Join-Path $env:LOCALAPPDATA "Programs\Python\Python313\python.exe")
)) {
    if (Test-Path $cand) { $PythonExe = $cand; break }
}

if (-not $SkipBuild) {
    Write-Host "=== [1/2] 增量解析 Demo 并更新全站静态数据 ===" -ForegroundColor Cyan
    & $PythonExe $Builder
    if ($LASTEXITCODE -ne 0) {
        Write-Host "[ERROR] 数据构建失败，请检查上方日志。" -ForegroundColor Red
        exit 1
    }
}

$Url = "http://127.0.0.1:$Port/"
Write-Host ""
Write-Host "=== [2/2] 启动妹JOR 数据台本地预览服务器（含 Demo 下载映射） ===" -ForegroundColor Green
Write-Host "访问地址: $Url" -ForegroundColor Yellow
Write-Host "静态目录: $WebDir" -ForegroundColor Gray
Write-Host "Demo目录: $DemoDir" -ForegroundColor Gray
Write-Host "按 Ctrl+C 停止服务。" -ForegroundColor Gray

if (-not $NoBrowser) {
    Start-Process $Url
}

& $PythonExe $Server --host 127.0.0.1 --port $Port --web-dir $WebDir --demo-dir $DemoDir
