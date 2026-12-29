@echo off
chcp 65001 >nul
title Stop PI STUDIO

set FOUND=0
for /f "tokens=5" %%a in ('netstat -ano ^| findstr ":4173 " ^| findstr "LISTENING"') do (
    set FOUND=1
    echo [PI STUDIO] 正在停止进程 PID %%a ...
    taskkill /F /PID %%a
)

rem PowerShell Get-NetTCPConnection fallback to catch any listener missed above
powershell -NoProfile -ExecutionPolicy Bypass -Command "$pids = @(Get-NetTCPConnection -LocalPort 4173 -State Listen -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique | Where-Object { $_ -gt 0 }); if ($pids.Count -gt 0) { foreach ($id in $pids) { Write-Host '[PI STUDIO] PowerShell 兜底停止进程 PID' $id; Stop-Process -Id $id -Force -ErrorAction SilentlyContinue }; exit 10 } else { exit 0 }"
if "%ERRORLEVEL%"=="10" set FOUND=1

if "%FOUND%"=="0" (
    echo [PI STUDIO] 未发现正在运行的 PI STUDIO (端口 4173 空闲)。
) else (
    echo [PI STUDIO] 已停止。
)

timeout /t 2 /nobreak >nul
