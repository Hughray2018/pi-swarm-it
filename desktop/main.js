"use strict";

/**
 * SWARM IT · Standalone-port Electron desktop shell (zero external deps besides electron).
 *
 * - Dedicated desktop port: DESKTOP_PORT (default 4175, isolated from web dev 4173);
 *   if occupied, automatically scans upward (e.g. 4175-4195) for a free local port.
 * - Always spawns and owns its own gui/server.mjs child process on that port
 *   (ELECTRON_RUN_AS_NODE=1, PORT=<desktopPort>, WORKSPACE_ROOT=<user workspace>),
 *   logging to .pi/telemetry/server.log, and cleanly stops only its own child on exit.
 * - Secure BrowserWindow (contextIsolation + preload bridge + sandbox), external links
 *   via shell.openExternal, tray menu with enterprise minimal theme toggle.
 */

const path = require("node:path");
const fs = require("node:fs");
const net = require("node:net");
const http = require("node:http");
const { spawn } = require("node:child_process");
const {
  app,
  BrowserWindow,
  Tray,
  Menu,
  dialog,
  ipcMain,
  shell,
} = require("electron");

const HOST = "127.0.0.1";
const DEFAULT_DESKTOP_PORT = 4175;
const MAX_PORT_SCAN = 20; // 4175-4195 inclusive
const REPO_ROOT = app.isPackaged ? process.resourcesPath : path.resolve(__dirname, "..");
const SERVER_SCRIPT = path.join(REPO_ROOT, "gui", "server.mjs");
// Portable resources are unpacked to a temporary location and may be read-only.
const DATA_ROOT = app.isPackaged ? path.join(app.getPath("userData"), "studio") : REPO_ROOT;
const DEFAULT_LOG_FILE = path.join(DATA_ROOT, ".pi", "telemetry", "server.log");

const ICON = path.join(app.isPackaged ? process.resourcesPath : __dirname, "build", process.platform === "win32" ? "icon.ico" : "icon.png");

let mainWindow = null;
let tray = null;
let trayMenu = null;
let managedServer = null;
let desktopPort = null;
let activeLogFile = DEFAULT_LOG_FILE;
let enterpriseMode = process.argv.includes("--enterprise");
let isQuitting = false;
let ipcRegistered = false;

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function resolveUserWorkspace() {
  const envWorkspace = String(process.env.SWARM_WORKSPACE_ROOT || process.env.WORKSPACE_ROOT || "").trim();
  if (envWorkspace) return path.resolve(envWorkspace);
  try {
    return path.join(app.getPath("documents"), "SWARM-IT-Workspace");
  } catch {
    return path.join(DATA_ROOT, "workspace");
  }
}

function isPortFree(port, host = HOST) {
  return new Promise((resolve) => {
    const srv = net.createServer();
    let done = false;
    const finish = (value) => {
      if (done) return;
      done = true;
      resolve(value);
    };
    srv.once("error", () => finish(false));
    srv.once("listening", () => {
      srv.close(() => finish(true));
    });
    try {
      srv.listen({ port, host, exclusive: true });
    } catch {
      finish(false);
    }
  });
}

async function pickDesktopPort() {
  const requestedRaw = Number(process.env.DESKTOP_PORT || DEFAULT_DESKTOP_PORT);
  const requested = Number.isInteger(requestedRaw) && requestedRaw >= DEFAULT_DESKTOP_PORT && requestedRaw <= DEFAULT_DESKTOP_PORT + MAX_PORT_SCAN
    ? requestedRaw
    : DEFAULT_DESKTOP_PORT;
  for (let i = 0; i <= MAX_PORT_SCAN; i++) {
    const p = DEFAULT_DESKTOP_PORT + (requested - DEFAULT_DESKTOP_PORT + i) % (MAX_PORT_SCAN + 1);
    if (await isPortFree(p)) return p;
  }
  return null;
}

function httpCheckReady() {
  return new Promise((resolve) => {
    const req = http.get(
      { host: HOST, port: desktopPort || DEFAULT_DESKTOP_PORT, path: "/api/runtime", timeout: 1200 },
      (res) => {
        res.resume();
        resolve(res.statusCode === 200);
      },
    );
    req.on("timeout", () => {
      try { req.destroy(); } catch {}
      resolve(false);
    });
    req.on("error", () => resolve(false));
  });
}

async function waitForServerReady(timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (!managedServer) return false;
    if (await httpCheckReady() && managedServer) return true;
    await delay(150);
  }
  return false;
}

function prepareLogFile() {
  try {
    fs.mkdirSync(path.dirname(DEFAULT_LOG_FILE), { recursive: true });
    activeLogFile = DEFAULT_LOG_FILE;
    return activeLogFile;
  } catch {}
  try {
    activeLogFile = path.join(app.getPath("userData"), "server.log");
    fs.mkdirSync(path.dirname(activeLogFile), { recursive: true });
    return activeLogFile;
  } catch {
    activeLogFile = DEFAULT_LOG_FILE;
    return null;
  }
}

function spawnServer() {
  if (!desktopPort) throw new Error("Desktop port not selected");
  const workspaceRoot = resolveUserWorkspace();
  try {
    fs.mkdirSync(workspaceRoot, { recursive: true });
  } catch {}

  const logFile = prepareLogFile();
  let logFd = null;
  if (logFile) {
    try {
      logFd = fs.openSync(logFile, "a");
      fs.writeSync(
        logFd,
        `\n[${new Date().toISOString()}] ==== SWARM IT desktop spawn (port ${desktopPort}, workspace ${workspaceRoot}) ====\n`,
      );
    } catch {
      logFd = null;
    }
  }

  // Fully inherit the user environment (PATH / USERPROFILE / APPDATA / LOCALAPPDATA etc.)
  // so the managed server can locate Node/Pi and the user's config regardless of launch method.
  const baseEnv = { ...process.env };
  const inheritedPath = baseEnv.PATH || baseEnv.Path || "";
  if (inheritedPath) {
    baseEnv.PATH = inheritedPath;
    baseEnv.Path = inheritedPath;
  }
  const child = spawn(process.execPath, [SERVER_SCRIPT], {
    cwd: DATA_ROOT,
    env: {
      ...baseEnv,
      ELECTRON_RUN_AS_NODE: "1",
      PORT: String(desktopPort),
      WORKSPACE_ROOT: workspaceRoot,
      SWARM_DATA_ROOT: app.isPackaged ? DATA_ROOT : "",
      SWARM_IT_DESKTOP: "1",
    },
    windowsHide: true,
    stdio: ["ignore", logFd === null ? "ignore" : logFd, logFd === null ? "ignore" : logFd],
  });
  if (logFd !== null) {
    try { fs.closeSync(logFd); } catch {}
  }
  child.on("exit", () => {
    if (managedServer === child) managedServer = null;
  });
  child.on("error", () => {
    if (managedServer === child) managedServer = null;
  });
  managedServer = child;
  return child;
}

function stopManagedServer() {
  return new Promise((resolve) => {
    if (!managedServer) {
      resolve();
      return;
    }
    const child = managedServer;
    managedServer = null;
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      resolve();
    };
    try {
      child.once("exit", finish);
    } catch {}
    try {
      child.kill();
    } catch {
      finish();
      return;
    }
    setTimeout(() => {
      try {
        if (!child.killed) child.kill("SIGKILL");
      } catch {}
      finish();
    }, 3000);
  });
}

function appUrl() {
  const port = desktopPort || DEFAULT_DESKTOP_PORT;
  return `http://${HOST}:${port}/${enterpriseMode ? "?theme=enterprise" : ""}`;
}

function loadAppPage() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  mainWindow.loadURL(appUrl());
}

function showMainWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) {
    createMainWindow();
    return;
  }
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

function isLocalAppUrl(rawUrl) {
  try {
    const u = new URL(rawUrl);
    const port = Number(u.port || (u.protocol === "https:" ? 443 : 80));
    return (u.hostname === HOST || u.hostname === "localhost") && port === (desktopPort || DEFAULT_DESKTOP_PORT);
  } catch {
    return false;
  }
}

function openExternalSafe(rawUrl) {
  try {
    const u = new URL(String(rawUrl || ""));
    if (u.protocol !== "http:" && u.protocol !== "https:") return false;
    shell.openExternal(u.href).catch(() => {});
    return true;
  } catch {
    return false;
  }
}

function createMainWindow() {
  if (mainWindow && !mainWindow.isDestroyed()) {
    showMainWindow();
    return;
  }
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 1024,
    minHeight: 680,
    show: false,
    autoHideMenuBar: true,
    icon: ICON,
    backgroundColor: enterpriseMode ? "#F4F6F9" : "#0D111E",
    title: "SWARM IT",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      backgroundThrottling: false,
    },
  });

  mainWindow.on("page-title-updated", event => event.preventDefault());
  mainWindow.once("ready-to-show", () => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.show();
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (!isLocalAppUrl(url)) openExternalSafe(url);
    return { action: "deny" };
  });

  mainWindow.webContents.on("will-navigate", (event, url) => {
    if (isLocalAppUrl(url)) return;
    event.preventDefault();
    openExternalSafe(url);
  });

  mainWindow.on("closed", () => {
    mainWindow = null;
  });

  loadAppPage();
}

function buildTrayMenu() {
  trayMenu = Menu.buildFromTemplate([
    { label: "显示主窗口", click: () => showMainWindow() },
    {
      label: "切换政企极简模式",
      type: "checkbox",
      checked: enterpriseMode,
      click: (menuItem) => {
        enterpriseMode = Boolean(menuItem.checked);
        loadAppPage();
      },
    },
    { type: "separator" },
    {
      label: "重启本地服务",
      click: () => {
        restartManagedServer().catch(() => {});
      },
    },
    {
      label: "退出并停止托管服务",
      click: () => {
        isQuitting = true;
        stopManagedServer().finally(() => app.quit());
      },
    },
  ]);
  if (tray) tray.setContextMenu(trayMenu);
}

function createTray() {
  try {
    tray = new Tray(ICON);
    tray.setToolTip("SWARM IT");
    buildTrayMenu();
    tray.on("click", () => showMainWindow());
    tray.on("double-click", () => showMainWindow());
  } catch {
    tray = null;
  }
}

async function restartManagedServer() {
  await stopManagedServer();
  spawnServer();
  const ready = await waitForServerReady(20000);
  if (ready) loadAppPage();
  return { ok: ready, ready, managed: true, port: desktopPort, workspaceRoot: resolveUserWorkspace() };
}

function registerIpc() {
  if (ipcRegistered) return;
  ipcRegistered = true;

  ipcMain.handle("dialog:pickDirectory", async (_event, defaultPath) => {
    const opts = { properties: ["openDirectory"] };
    if (typeof defaultPath === "string" && defaultPath.trim()) {
      opts.defaultPath = defaultPath.trim();
    }
    const result = await dialog.showOpenDialog(opts);
    if (!result || result.canceled) return null;
    return Array.isArray(result.filePaths) && result.filePaths.length > 0 ? result.filePaths[0] : null;
  });

  ipcMain.handle("server:restart", async () => {
    try {
      return await restartManagedServer();
    } catch (err) {
      return { ok: false, ready: false, error: String(err && err.message ? err.message : err) };
    }
  });

  ipcMain.handle("shell:openExternal", async (_event, rawUrl) => openExternalSafe(rawUrl));

  ipcMain.handle("app:meta", async () => ({
    isDesktop: true,
    appVersion: app.getVersion(),
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    node: process.versions.node,
    platform: process.platform,
    port: desktopPort,
    workspaceRoot: resolveUserWorkspace(),
    packaged: app.isPackaged,
    managedServer: Boolean(managedServer),
    enterpriseMode,
  }));
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (mainWindow) showMainWindow();
  });

  app.whenReady().then(async () => {
    Menu.setApplicationMenu(null);
    registerIpc();
    desktopPort = await pickDesktopPort();
    if (!desktopPort) {
      dialog.showErrorBox(
        "SWARM IT",
        `无法在 ${DEFAULT_DESKTOP_PORT}-${DEFAULT_DESKTOP_PORT + MAX_PORT_SCAN} 范围内找到可用本地端口。`,
      );
      isQuitting = true;
      app.quit();
      return;
    }
    spawnServer();
    const ready = await waitForServerReady(20000);
    if (!ready) {
      dialog.showErrorBox(
        "SWARM IT",
        `无法连接本地服务 http://${HOST}:${desktopPort}\n请检查 Node 环境与日志：${activeLogFile}`,
      );
      isQuitting = true;
      await stopManagedServer();
      app.quit();
      return;
    }
    createMainWindow();
    createTray();
  });

  app.on("window-all-closed", () => {
    app.quit();
  });

  app.on("activate", () => {
    if (mainWindow) showMainWindow();
  });

  app.on("before-quit", () => {
    if (managedServer && !isQuitting) {
      isQuitting = true;
      try { managedServer.kill(); } catch {}
      managedServer = null;
    }
  });
}
