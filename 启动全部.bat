@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

echo ============================================
echo   微商城 一键启动（server + admin + web）
echo ============================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [错误] 没有检测到 Node.js，请先安装 Node 22.5 或更高版本：https://nodejs.org
  echo.
  pause
  exit /b 1
)

for /f "tokens=*" %%v in ('node -v') do echo 当前 Node 版本：%%v
for /f "tokens=1 delims=." %%m in ('node -p "process.versions.node"') do set NODE_MAJOR=%%m
if %NODE_MAJOR% LSS 22 (
  echo.
  echo [错误] Node.js 主版本过低，本项目用到内置模块 node:sqlite，需要 22.5 及以上。
  echo 请到 https://nodejs.org 下载 LTS 版本覆盖安装后重试。
  echo.
  pause
  exit /b 1
)
echo.

if not exist "server\node_modules" (
  echo [准备] 首次运行：安装 server 依赖，请稍候...
  pushd "server"
  call npm install
  popd
)
if not exist "admin\node_modules" (
  echo [准备] 首次运行：安装 admin 依赖，请稍候...
  pushd "admin"
  call npm install
  popd
)
if not exist "web\node_modules" (
  echo [准备] 首次运行：安装 web 依赖，请稍候...
  pushd "web"
  call npm install
  popd
)
echo.

echo [1/3] 启动接口服务  http://localhost:3000
start "微商城 server" cmd /k "cd /d %~dp0server && node src/index.js"
ping -n 3 127.0.0.1 >nul

echo [2/3] 启动后台管理  http://localhost:5173   账号 cjc / 123456
start "微商城 admin" cmd /k "cd /d %~dp0admin && node node_modules\vite\bin\vite.js --port 5173 --host"
ping -n 3 127.0.0.1 >nul

echo [3/3] 启动移动端前台  http://localhost:5174
start "微商城 web" cmd /k "cd /d %~dp0web && node node_modules\vite\bin\vite.js --port 5174 --host"

echo.
echo 三个窗口已打开，首次启动约 5-10 秒，看到 ready 即可访问：
echo   前台  http://localhost:5174
echo   后台  http://localhost:5173   账号 cjc / 123456
echo   接口  http://localhost:3000/api/health
echo.
echo 关闭服务：双击「停止全部.bat」
echo.
pause
