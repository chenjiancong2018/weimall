@echo off
chcp 65001 >nul
echo 正在停止占用 3000 / 5173 / 5174 端口的进程...
echo.
for %%P in (3000 5173 5174) do (
  for /f "tokens=5" %%I in ('netstat -ano ^| findstr ":%%P " ^| findstr LISTENING') do (
    taskkill /f /pid %%I >nul 2>nul && echo   端口 %%P 已停止 ^(PID %%I^)
  )
)
echo.
echo 完成。三个 cmd 窗口如果还开着，直接关掉即可。
echo.
pause