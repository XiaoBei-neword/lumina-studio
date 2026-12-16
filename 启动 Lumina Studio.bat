@echo off
chcp 65001 >nul
cd /d "%~dp0"
if not exist "dist\index.html" (
  echo [Lumina Studio] 首次运行正在构建应用...
  call npm run build
)
if not exist "dist-electron\main.js" (
  call npm run build:electron
)
start "" npx electron .
