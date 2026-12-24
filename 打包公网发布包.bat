@echo off
chcp 65001 >nul
setlocal
set "ROOT_DIR=%~dp0"
if "%ROOT_DIR:~-1%"=="\" set "ROOT_DIR=%ROOT_DIR:~0,-1%"
set "PATH=%LOCALAPPDATA%\Programs\Python\Python314;%LOCALAPPDATA%\Programs\Python\Python313;%PATH%"
cd /d "%ROOT_DIR%"
echo [1/2] 正在增量解析 Demo 并更新赛事静态数据...
python "%ROOT_DIR%\tools\site_builder\build_site_data.py"
if errorlevel 1 (
  echo [ERROR] 数据构建失败，请检查上方日志。
  pause
  exit /b 1
)
echo.
echo [2/2] 正在生成公网静态发布压缩包 meijor_web_deploy.zip ...
python "%ROOT_DIR%\tools\site_builder\pack_deploy_zip.py"
if errorlevel 1 (
  echo [ERROR] 打包失败。
  pause
  exit /b 1
)
echo.
echo [完成] 可直接将 %ROOT_DIR%\meijor_web_deploy.zip 上传到腾讯云 EdgeOne Pages / 阿里云 ESA / Netlify！
pause
