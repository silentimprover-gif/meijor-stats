@echo off
chcp 65001 >nul
set "PATH=C:\Program Files\nodejs;%APPDATA%\npm;C:\Program Files\Git\cmd;%PATH%"
cd /d "%~dp0"

echo [1/2] 正在增量解析 Demo 并重建静态赛事数据...
python "%~dp0tools\site_builder\build_site_data.py"
if errorlevel 1 (
  echo [ERROR] 数据构建失败，已中止线上发布。
  pause
  exit /b 1
)

echo.
echo [2/2] 正在将 web 目录推送到 Netlify 生产环境...
call netlify.cmd deploy --prod --dir="%~dp0web"
if errorlevel 1 (
  echo.
  echo [ERROR] 推送失败，请检查网络或运行 netlify.cmd login 重新授权。
  pause
  exit /b 1
)

echo.
echo [完成] 线上公网站点 https://meijor-stats.netlify.app/ 已实时更新！
pause
