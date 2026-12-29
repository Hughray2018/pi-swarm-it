# SWARM IT Desktop (Optional Electron Shell)

可选的独立桌面壳，仅包装根目录零依赖 Web 服务 `gui/server.mjs`，不改变也不污染根目录的零依赖架构。

## 运行（Windows 10 / Windows 11 / Linux）

```bash
cd desktop
npm install
npm start
```

- 启动时在独立桌面端口（默认 `4175`，被占用时自动向上探测）启动并托管 `../gui/server.mjs`，不会干扰已有的 Web 开发端口（如 `4173`）。
- 桌面壳退出时会回收自己托管的服务进程；日志写入本地运行目录的 `.pi/telemetry/server.log`。
- 推荐直接使用根目录的零依赖 Web 模式：`start-studio.bat` 或 `node gui/server.mjs`。

## 极简办公主题

```bash
npm start -- --enterprise
```

或右键系统托盘图标选择「切换极简办公主题」，将打开 `?theme=enterprise` 极简办公主题。

## 打包

```bash
npm run pack       # electron-builder --dir
npm run dist:win   # Windows portable 包
```

## 旧版 Windows / 受限环境

Electron 33 不支持 Windows 7，且部分受限环境会禁止安装外来桌面程序。请直接使用 **零依赖 B/S Web 模式**：
在任意带 Node.js 22+ 的机器上运行 `node gui/server.mjs`（或 `start-studio.bat`），通过浏览器访问 `http://localhost:4173` 即可，无需安装 Electron。

## 托盘菜单

- 显示主窗口
- 切换极简办公主题
- 重启本地服务（仅重启由桌面壳托管的服务）
- 退出并停止托管服务
