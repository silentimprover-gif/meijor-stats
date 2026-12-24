@echo off
chcp 65001 >nul
set "PATH=C:\Program Files\nodejs;%APPDATA%\npm;%PATH%"
cd /d "%~dp0"

set "PROJECT_NAME=meijor-stats"
set "DEPLOY_AREA=global"

echo [1/3] 正在增量解析 Demo 并重建静态赛事数据...
python "%~dp0tools\site_builder\build_site_data.py"
if errorlevel 1 (
  echo [ERROR] 数据构建失败，已中止线上发布。
  pause
  exit /b 1
)

echo.
echo [2/3] 正在同步更新本地离线发布包 meijor_web_deploy.zip ...
python "%~dp0tools\site_builder\pack_deploy_zip.py"

echo.
echo [3/3] 正在推送 web 到腾讯云 EdgeOne Pages (%PROJECT_NAME% / %DEPLOY_AREA%) ...
call edgeone.cmd makers deploy "%~dp0web" -n %PROJECT_NAME% -e production -a %DEPLOY_AREA%
if errorlevel 1 (
  echo.
  echo [ERROR] 推送失败。如果尚未登录，请先双击「1_登录腾讯云EdgeOne.bat」完成一次登录。
  pause
  exit /b 1
)

echo.
echo [完成] 线上公网站点已同步更新！
pause
