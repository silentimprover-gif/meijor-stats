@echo off
chcp 65001 >nul
cd /d "%~dp0"

:MENU
cls
echo ========================================================================
echo   妹JOR 数据台 · CS2 3K/4K/5K 第一视角精彩集锦自动录制中心
echo ========================================================================
echo.
echo   [1] 环境自检 ^& 统计全部 3K/4K/5K 数量（不启动游戏）
echo   [2] 试录 1 条（先录 m20 R3 流星 5K ACE，验证 CS2 + OBS 联动）
echo   [3] 全自动批量录制全部 5K + 4K 高光（断点续录，推荐先录）
echo   [4] 全自动批量录制指定单场（例如输入 m20、m18）
echo   [5] 生成免 OBS 游戏内 F8 一键切镜播单（适合 ShadowPlay/手动录）
echo   [6] 一键开启 OBS WebSocket 服务（请先关闭 OBS 后执行）
echo   [7] 导出高光索引表 clips_index.csv（方便对照填 B站 BV 号）
echo   [8] 将已录视频 / B站 BV 号批量绑定到网站并更新数据
echo   [0] 退出
echo.
set /p choice=请输入数字选项并回车: 

if "%choice%"=="1" goto CHECK
if "%choice%"=="2" goto TEST_ACE
if "%choice%"=="3" goto REC_4K5K
if "%choice%"=="4" goto REC_MATCH
if "%choice%"=="5" goto PLAYLIST
if "%choice%"=="6" goto ENABLE_WS
if "%choice%"=="7" goto EXPORT_CSV
if "%choice%"=="8" goto LINK_VIDEOS
if "%choice%"=="0" exit /b 0
goto MENU

:CHECK
python "tools\highlight_recorder\record_highlights.py" --check
pause
goto MENU

:TEST_ACE
echo.
echo [提示] 请确认 OBS Studio 已打开，且已添加 CS2 采集源 + 开启 WebSocket 服务！
pause
python "tools\highlight_recorder\record_highlights.py" --match m20 --round 3 --min-kills 5
pause
goto MENU

:REC_4K5K
echo.
echo [提示] 将自动跳过已录过的片段（断点续录），请确认 OBS Studio 已打开！
pause
python "tools\highlight_recorder\record_highlights.py" --min-kills 4 --only-missing
pause
goto MENU

:REC_MATCH
echo.
set /p mid=请输入场次编号（如 m20 或 m18，多场用逗号隔开）: 
set /p mk=最低击杀数（输入 3 录含三杀，输入 4 仅录四杀五杀，默认 3）: 
if "%mk%"=="" set mk=3
python "tools\highlight_recorder\record_highlights.py" --match "%mid%" --min-kills %mk% --only-missing
pause
goto MENU

:PLAYLIST
echo.
set /p pmid=请输入要生成播单的场次（直接回车则生成全部 5K+4K 播单）: 
if "%pmid%"=="" (
  python "tools\highlight_recorder\record_highlights.py" --mode playlist --min-kills 4
) else (
  python "tools\highlight_recorder\record_highlights.py" --mode playlist --match "%pmid%" --min-kills 3
)
pause
goto MENU

:ENABLE_WS
python "tools\highlight_recorder\record_highlights.py" --enable-obs-ws
pause
goto MENU

:EXPORT_CSV
python "tools\highlight_recorder\record_highlights.py" --min-kills 3 --export-csv
pause
goto MENU

:LINK_VIDEOS
echo.
echo 请选择绑定方式：
echo   [A] 绑定单条（如 m20_r3=BV1xxxxxxxxx）
echo   [B] 按对象存储域名批量绑定 highlights_mp4/ 下全部 MP4（如 Cloudflare R2）
echo   [C] 按 B站多 P 合集 BV 号批量绑定（按录制顺序自动分 P）
echo   [D] 从 highlights_mp4\clips_index.csv 批量导入
set /p ltype=请输入 A / B / C / D: 
if /i "%ltype%"=="A" (
  set /p pair=请输入 键=链接（例如 m20_r3=BV1xx411c7mD）: 
  python "tools\highlight_recorder\link_videos.py" --set "%pair%"
)
if /i "%ltype%"=="B" (
  set /p burl=请输入公网目录前缀（例如 https://pub-xxx.r2.dev/meijor/）: 
  python "tools\highlight_recorder\link_videos.py" --base-url "%burl%"
)
if /i "%ltype%"=="C" (
  set /p bv=请输入 B站合集 BV 号（例如 BV1xxxxxxxxx）: 
  python "tools\highlight_recorder\link_videos.py" --bilibili-collection "%bv%"
)
if /i "%ltype%"=="D" (
  python "tools\highlight_recorder\link_videos.py" --csv "highlights_mp4\clips_index.csv"
)
pause
goto MENU
