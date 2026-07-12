import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("intellescopeShell", {
  setMode: (mode) => ipcRenderer.send("desktop:set-mode", mode),
  navigateResearch: (url) => ipcRenderer.send("desktop:navigate-research-chrome", url),
  researchNav: (action) => ipcRenderer.send("desktop:research-nav", action),
  setSharingPaused: (paused) =>
    ipcRenderer.send("desktop:set-research-sharing-paused", Boolean(paused)),
  onResearchUrl: (callback) => {
    const handler = (_event, url) => callback(url);
    ipcRenderer.on("desktop:research-url", handler);
    return () => ipcRenderer.removeListener("desktop:research-url", handler);
  },
  onMode: (callback) => {
    const handler = (_event, mode) => callback(mode);
    ipcRenderer.on("desktop:mode", handler);
    return () => ipcRenderer.removeListener("desktop:mode", handler);
  },
});
