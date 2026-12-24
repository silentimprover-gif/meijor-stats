@echo off
chcp 65001 >nul
set "PATH=C:\Program Files\nodejs;%APPDATA%\npm;%PATH%"
cd /d "%~dp0"

echo ========================================================
echo   腾讯云 EdgeOne CLI 首次登录（只需登录一次）
echo ========================================================
echo.
echo 请选择你的腾讯云账号站点：
echo   [1] 中国站 (cloud.tencent.com，国内微信/手机号扫码，推荐)
echo   [2] 国际站 (edgeone.ai / pages.edgeone.ai)
echo.
set /p SITE_CHOICE=请输入 1 或 2 后按回车（默认 1）: 
if "%SITE_CHOICE%"=="2" (
  set "SITE_FLAG=global"
) else (
  set "SITE_FLAG=china"
)

echo.
echo 正在打开浏览器进行腾讯云 EdgeOne (%SITE_FLAG%) 授权登录...
call edgeone.cmd login -s %SITE_FLAG%
if errorlevel 1 (
  echo [提示] 登录未完成，请检查上方输出后重试。
  pause
  exit /b 1
)

echo.
echo [验证] 当前已登录账号：
call edgeone.cmd whoami
pause
