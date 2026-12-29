"use strict";

const { contextBridge, ipcRenderer } = require("electron");

// Strict isolation bridge: no Node APIs are exposed to the renderer.
contextBridge.exposeInMainWorld("swarmDesktop", {
  isDesktop: true,
  pickDirectory: (defaultPath) => ipcRenderer.invoke("dialog:pickDirectory", defaultPath),
  restartServer: () => ipcRenderer.invoke("server:restart"),
  openExternal: (url) => ipcRenderer.invoke("shell:openExternal", url),
  getMeta: () => ipcRenderer.invoke("app:meta"),
});
