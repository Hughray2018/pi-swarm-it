@echo off
chcp 65001 >nul
title PI STUDIO - CDP Browser (GitHub Login)
cd /d "%~dp0"

echo [PI STUDIO] 正在启动 CDP 浏览器 (端口 9222) ...
echo [PI STUDIO] 用户数据目录: %~dp0.cdp-profile
echo [PI STUDIO] 请在打开的浏览器窗口中手动登录 GitHub，登录态会保存在本地配置目录中。
echo.

node scripts/cdp.mjs launch https://github.com/login

echo.
echo [PI STUDIO] 浏览器已拉起。可保持此窗口关闭，登录完成后按任意键退出本提示。
pause >nul
