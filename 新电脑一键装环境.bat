@echo off
chcp 65001 >nul
set "PATH=%LOCALAPPDATA%\Programs\Python\Python314;%LOCALAPPDATA%\Programs\nodejs;C:\Program Files\nodejs;%APPDATA%\npm;C:\Program Files\Git\cmd;%PATH%"
cd /d "%~dp0"

echo ========================================================
echo   妹JOR 数据台 — 新电脑一键初始化环境 (Cloudflare Pages)
echo ========================================================
echo.

echo [1/4] 检查/安装 Python 依赖（demoparser2 / pandas / polars / pillow）...
python -m pip install -r "%~dp0requirements.txt" -i https://pypi.tuna.tsinghua.edu.cn/simple
if errorlevel 1 (
  echo [WARN] Python 依赖安装失败，请确认本机已安装 Python 3（winget install -e --id Python.Python.3.13）。
)

echo.
echo [2/4] 检查 Node.js 与 Cloudflare 官方 CLI (cf) ...
where node >nul 2>nul
if errorlevel 1 (
  echo 正在通过 winget 安装 Node.js LTS ...
  winget install -e --id OpenJS.NodeJS.LTS --accept-package-agreements --accept-source-agreements
  set "PATH=C:\Program Files\nodejs;%APPDATA%\npm;%PATH%"
)

where cloudflare.cmd >nul 2>nul
if errorlevel 1 (
  echo 正在安装 Cloudflare 官方 CLI (cf) ...
  call npm.cmd install -g cf
)

echo.
echo [3/4] 授权登录 Cloudflare（请用同一账号 silentimprover@163.com 在浏览器点 Allow）...
set "NODE_USE_ENV_PROXY=1"
call cloudflare.cmd auth login --no-use-keyring --no-device

echo.
echo [4/4] 检查 Cloudflare 账号与 Pages 项目状态...
call cloudflare.cmd auth whoami
echo.
echo [完成] 新电脑环境初始化完毕！
echo        以后每次改完代码或解析完新 Demo，直接双击「双电脑协作同步.bat」即可推送 GitHub 并同步上线到 https://meijor-stats.pages.dev/ ！
pause
