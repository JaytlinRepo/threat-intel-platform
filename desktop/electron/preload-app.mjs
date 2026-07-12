import { contextBridge, ipcRenderer } from "electron";

/**
 * Injected into the enterprise platform webview.
 * The Next.js agent reads this to see research-browser context and propose navigations.
 */
contextBridge.exposeInMainWorld("intellescopeDesktop", {
  isDesktop: true,
  product: "enterprise",
  getResearchContext: () => ipcRenderer.invoke("desktop:get-research-context"),
  setResearchSharingPaused: (paused) =>
    ipcRenderer.invoke("desktop:set-research-sharing-paused", Boolean(paused)),
  navigateResearch: (url) => ipcRenderer.invoke("desktop:navigate-research", String(url || "")),
  openResearchTab: (url) => ipcRenderer.invoke("desktop:open-research-tab", String(url || "")),
  onResearchContextChanged: (callback) => {
    if (typeof callback !== "function") return () => {};
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on("desktop:research-context", handler);
    return () => ipcRenderer.removeListener("desktop:research-context", handler);
  },
});
