@echo off
chcp 65001 >nul
setlocal
set "ROOT_DIR=%~dp0"
if "%ROOT_DIR:~-1%"=="\" set "ROOT_DIR=%ROOT_DIR:~0,-1%"
set "PATH=%LOCALAPPDATA%\Programs\Python\Python314;%LOCALAPPDATA%\Programs\Python\Python313;%LOCALAPPDATA%\Programs\nodejs;C:\Program Files\nodejs;%APPDATA%\npm;%PATH%"
cd /d "%ROOT_DIR%"

echo [1/2] 正在增量解析 Demo 并重建静态赛事数据...
python "%ROOT_DIR%\tools\site_builder\build_site_data.py"
if errorlevel 1 (
  echo [ERROR] 数据构建失败，已中止线上发布。
  pause
  exit /b 1
)

echo.
echo [2/2] 正在将 %ROOT_DIR%\web 推送到 Netlify 生产环境...
call netlify.cmd deploy --prod --dir="%ROOT_DIR%\web"
if errorlevel 1 (
  echo.
  echo [ERROR] 推送失败，请检查网络或先运行 netlify.cmd login 完成账号授权。
  pause
  exit /b 1
)

echo.
echo [完成] 线上公网站点已实时更新！
pause
