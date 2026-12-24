@echo off
chcp 65001 >nul
setlocal
set "ROOT_DIR=%~dp0"
if "%ROOT_DIR:~-1%"=="\" set "ROOT_DIR=%ROOT_DIR:~0,-1%"
set "PATH=%LOCALAPPDATA%\Programs\nodejs;C:\Program Files\nodejs;%APPDATA%\npm;%PATH%"
cd /d "%ROOT_DIR%"

echo ============================================================
echo   妹JOR 数据台 - Netlify 账号一键登录授权
echo   即将打开浏览器，请使用 silentimprover@163.com 登录并点击 Authorize
echo ============================================================
echo.
call netlify.cmd login
echo.
call netlify.cmd status
pause
