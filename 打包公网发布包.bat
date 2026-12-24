@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo [1/2] 正在增量解析 Demo 并更新赛事静态数据...
python "%~dp0tools\site_builder\build_site_data.py"
if errorlevel 1 (
  echo [ERROR] 数据构建失败，请检查上方日志。
  pause
  exit /b 1
)
echo.
echo [2/2] 正在生成公网静态发布压缩包 meijor_web_deploy.zip ...
python "%~dp0tools\site_builder\pack_deploy_zip.py"
if errorlevel 1 (
  echo [ERROR] 打包失败。
  pause
  exit /b 1
)
echo.
echo [完成] 已生成 %~dp0meijor_web_deploy.zip！
pause
