@echo off
chcp 65001 >nul
cd /d "%~dp0"
node server\scripts\preflight.js
echo.
pause