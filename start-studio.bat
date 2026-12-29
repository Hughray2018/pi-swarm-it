@echo off
chcp 65001 >nul
title PI STUDIO - Multi-Agent Pixel Workspace
cd /d "%~dp0"

echo [PI STUDIO] 正在检查端口 4173 ...
for /f "tokens=5" %%a in ('netstat -ano ^| findstr ":4173 " ^| findstr "LISTENING"') do (
    echo [PI STUDIO] 发现旧进程 PID %%a，正在重启...
    taskkill /F /PID %%a >nul 2>&1
)

rem PowerShell Get-NetTCPConnection fallback to catch any listener missed above
powershell -NoProfile -ExecutionPolicy Bypass -Command "Get-NetTCPConnection -LocalPort 4173 -State Listen -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique | ForEach-Object { if ($_ -gt 0) { Write-Host '[PI STUDIO] PowerShell 兜底清理 PID' $_; Stop-Process -Id $_ -Force -ErrorAction SilentlyContinue } }" >nul 2>&1

timeout /t 1 /nobreak >nul
echo [PI STUDIO] 正在启动 http://localhost:4173 ...
start "" "http://localhost:4173"
node gui/server.mjs

pause
