@echo off
chcp 65001 >nul
set "PATH=C:\Program Files\nodejs;%APPDATA%\npm;C:\Program Files\Git\cmd;%PATH%"
cd /d "%~dp0"

echo ========================================================
echo   妹JOR 数据台 — 新电脑一键初始化环境
echo ========================================================
echo.

echo [1/4] 检查/安装 Python 依赖（demoparser2 / pandas / polars / pillow）...
python -m pip install -r "%~dp0requirements.txt" -i https://pypi.tuna.tsinghua.edu.cn/simple
if errorlevel 1 (
  echo [WARN] Python 依赖安装失败，请确认本机已安装 Python 3（winget install -e --id Python.Python.3.13）。
)

echo.
echo [2/4] 检查 Node.js 与 netlify-cli ...
where node >nul 2>nul
if errorlevel 1 (
  echo 正在通过 winget 安装 Node.js LTS ...
  winget install -e --id OpenJS.NodeJS.LTS --accept-package-agreements --accept-source-agreements
  set "PATH=C:\Program Files\nodejs;%APPDATA%\npm;%PATH%"
)

where netlify.cmd >nul 2>nul
if errorlevel 1 (
  echo 正在通过国内镜像安装 netlify-cli ...
  call npm.cmd install -g netlify-cli --registry=https://registry.npmmirror.com
)

echo.
echo [3/4] 授权登录 Netlify（请用同一账号 silentimprover@163.com 点 Authorize）...
call netlify.cmd login

echo.
echo [4/4] 检查站点绑定状态...
call netlify.cmd status
echo.
echo [完成] 新电脑环境初始化完毕！以后直接双击「双电脑协作同步.bat」即可安全同步与发布。
pause
