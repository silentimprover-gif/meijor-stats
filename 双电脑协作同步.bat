@echo off
chcp 65001 >nul
set "PATH=%LOCALAPPDATA%\Programs\Python\Python314;%LOCALAPPDATA%\Programs\nodejs;%LOCALAPPDATA%\Programs\Git\cmd;C:\Program Files\nodejs;%APPDATA%\npm;C:\Program Files\Git\cmd;%PATH%"
cd /d "%~dp0"

echo ========================================================
echo   妹JOR 数据台 — 双电脑安全同步与线上发布
echo ========================================================
echo.

git remote get-url origin >nul 2>nul
if errorlevel 1 (
  echo [提示] 当前尚未绑定远端 Git 仓库（origin）。
  echo        请先在 GitHub / Gitee 建好私有仓库后执行：
  echo          git remote add origin 你的仓库地址
  echo          git push -u origin main
  echo.
  pause
  exit /b 1
)

echo [1/4] 先从远端拉取另一台电脑的最新修改（防止互相覆盖）...
git pull --rebase --autostash origin main
if errorlevel 1 (
  echo.
  echo [STOP] 拉取合并时发现两台电脑改了同一处代码，已自动暂停发布以防覆盖！
  echo        请解决冲突后再运行本脚本（或把报错发给 AI 助手帮你合并）。
  pause
  exit /b 1
)

echo.
set /p REBUILD=是否需要扫描 demo\妹2 增量解析新比赛录像？(y/N，默认 N 跳过): 
if /i "%REBUILD%"=="y" (
  echo [2/4] 正在增量解析新 Demo 并重建静态数据...
  python "%~dp0tools\site_builder\build_site_data.py"
  if errorlevel 1 (
    echo [ERROR] Demo 解析失败，已中止同步。
    pause
    exit /b 1
  )
) else (
  echo [2/4] 跳过 Demo 解析，直接同步当前网页与数据改动。
)

echo.
echo [3/4] 提交并推送本机改动到私有 Git 仓库...
git add -A
git diff --cached --quiet
if errorlevel 1 (
  set "MSG=sync: %DATE% %TIME:~0,8%"
  git commit -m "%MSG%"
  git push origin main
  if errorlevel 1 (
    echo [ERROR] Git 推送失败，请检查网络或重新拉取。
    pause
    exit /b 1
  )
) else (
  echo 本地无新代码变更，跳过 Git 提交。
)

echo.
echo [4/4] 线上发布状态（Cloudflare Pages）...
echo   - 若已将 GitHub 仓库绑定到 Cloudflare Pages：刚刚的 git push 已自动触发线上构建（约 20 秒生效，无限免费）！
where wrangler.cmd >nul 2>nul
if not errorlevel 1 (
  set /p DO_WRANGLER=是否同时用本地 wrangler 手动直推一次到 Cloudflare Pages？(y/N，默认 N 跳过): 
  if /i "%DO_WRANGLER%"=="y" (
    call wrangler.cmd pages deploy "%~dp0web" --project-name=meijor-stats --branch=main
  )
)

echo.
echo [完成] Git 仓库已同步为最新版本！
pause
