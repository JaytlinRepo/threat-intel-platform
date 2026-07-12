import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  app,
  BrowserView,
  BrowserWindow,
  ipcMain,
  session,
  shell,
} from "electron";
import { RESEARCH_EXTRACT_SCRIPT } from "./research-extract.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

const DEFAULT_DEV_PLATFORM_URL = "http://localhost:3001/home";
const DEFAULT_PACKAGED_PLATFORM_URL = "https://intellescope.io/home";

function platformUrl() {
  const fromEnv = process.env.INTELLESCOPE_DESKTOP_URL?.trim();
  if (fromEnv) return fromEnv;
  return app.isPackaged ? DEFAULT_PACKAGED_PLATFORM_URL : DEFAULT_DEV_PLATFORM_URL;
}

const RESEARCH_HOME =
  process.env.INTELLESCOPE_RESEARCH_HOME?.trim() || "https://www.cisa.gov/known-exploited-vulnerabilities-catalog";

const CHROME_HEIGHT = 56;
/** Max extract refresh rate while navigating. */
const EXTRACT_DEBOUNCE_MS = 450;

/** @typedef {"platform" | "split" | "research"} DesktopMode */

/** @type {BrowserWindow | null} */
let mainWindow = null;
/** @type {BrowserView | null} */
let platformView = null;
/** @type {BrowserView | null} */
let researchView = null;
/** @type {DesktopMode} */
let mode = "split";
let sharingPaused = false;
/** @type {import("./research-extract.mjs") extends never ? never : object | null} */
let latestResearchContext = null;
let extractTimer = null;

function iconPath() {
  if (process.platform === "darwin") {
    return path.join(ROOT, "icons", "icon.icns");
  }
  return path.join(ROOT, "icons", "icon-256.png");
}

function isSafeHttpUrl(raw) {
  try {
    const url = new URL(raw);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

function normalizeNavigateUrl(raw) {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return null;
  if (isSafeHttpUrl(trimmed)) return trimmed;
  if (isSafeHttpUrl(`https://${trimmed}`)) return `https://${trimmed}`;
  return null;
}

function layoutViews() {
  if (!mainWindow || !platformView || !researchView) return;
  const { width, height } = mainWindow.getContentBounds();
  const bodyHeight = Math.max(120, height - CHROME_HEIGHT);
  const y = CHROME_HEIGHT;

  if (mode === "platform") {
    platformView.setBounds({ x: 0, y, width, height: bodyHeight });
    researchView.setBounds({ x: 0, y: height + 10, width: 0, height: 0 });
    return;
  }
  if (mode === "research") {
    researchView.setBounds({ x: 0, y, width, height: bodyHeight });
    platformView.setBounds({ x: 0, y: height + 10, width: 0, height: 0 });
    return;
  }
  const split = Math.floor(width * 0.55);
  platformView.setBounds({ x: 0, y, width: split, height: bodyHeight });
  researchView.setBounds({
    x: split,
    y,
    width: Math.max(240, width - split),
    height: bodyHeight,
  });
}

function publishResearchContext(payload) {
  latestResearchContext = {
    ...payload,
    sharingPaused,
  };
  if (platformView) {
    platformView.webContents.send("desktop:research-context", latestResearchContext);
  }
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(
      "desktop:research-url",
      latestResearchContext?.url || ""
    );
  }
}

async function extractResearchContext() {
  if (!researchView || sharingPaused) {
    publishResearchContext({
      url: researchView?.webContents.getURL() || "",
      title: researchView?.webContents.getTitle() || "",
      selection: "",
      description: "",
      extractedText: "",
      capturedAt: new Date().toISOString(),
      sharingPaused: true,
    });
    return;
  }
  try {
    const result = await researchView.webContents.executeJavaScript(
      RESEARCH_EXTRACT_SCRIPT,
      true
    );
    publishResearchContext(result && typeof result === "object" ? result : {});
  } catch (error) {
    publishResearchContext({
      url: researchView.webContents.getURL(),
      title: researchView.webContents.getTitle(),
      selection: "",
      description: "",
      extractedText: "",
      capturedAt: new Date().toISOString(),
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

function scheduleExtract() {
  if (extractTimer) clearTimeout(extractTimer);
  extractTimer = setTimeout(() => {
    void extractResearchContext();
  }, EXTRACT_DEBOUNCE_MS);
}

function attachResearchListeners(view) {
  const { webContents } = view;
  webContents.setWindowOpenHandler(({ url }) => {
    if (isSafeHttpUrl(url)) {
      void webContents.loadURL(url);
    } else {
      void shell.openExternal(url);
    }
    return { action: "deny" };
  });
  webContents.on("did-navigate", () => scheduleExtract());
  webContents.on("did-navigate-in-page", () => scheduleExtract());
  webContents.on("did-finish-load", () => scheduleExtract());
  webContents.on("page-title-updated", () => scheduleExtract());
  webContents.on("found-in-page", () => scheduleExtract());
}

function createPlatformView() {
  const view = new BrowserView({
    webPreferences: {
      preload: path.join(__dirname, "preload-app.mjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  void view.webContents.loadURL(platformUrl());
  view.webContents.setWindowOpenHandler(({ url }) => {
    if (isSafeHttpUrl(url)) {
      void shell.openExternal(url);
    }
    return { action: "deny" };
  });
  return view;
}

function createResearchView() {
  const view = new BrowserView({
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  attachResearchListeners(view);
  void view.webContents.loadURL(RESEARCH_HOME);
  return view;
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1100,
    minHeight: 700,
    title: "Intellescope",
    backgroundColor: "#0B1018",
    icon: iconPath(),
    webPreferences: {
      preload: path.join(__dirname, "preload-shell.mjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  void mainWindow.loadFile(path.join(ROOT, "renderer", "shell.html"));

  platformView = createPlatformView();
  researchView = createResearchView();
  mainWindow.addBrowserView(platformView);
  mainWindow.addBrowserView(researchView);

  mainWindow.on("resize", layoutViews);
  mainWindow.on("closed", () => {
    mainWindow = null;
    platformView = null;
    researchView = null;
  });

  layoutViews();
  scheduleExtract();
}

function setMode(next) {
  if (next !== "platform" && next !== "split" && next !== "research") return;
  mode = next;
  layoutViews();
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send("desktop:mode", mode);
  }
}

async function navigateResearch(raw) {
  const url = normalizeNavigateUrl(raw);
  if (!url || !researchView) return { ok: false, message: "Invalid URL." };
  if (mode === "platform") setMode("split");
  await researchView.webContents.loadURL(url);
  scheduleExtract();
  return { ok: true, message: `Opened ${url}` };
}

function registerIpc() {
  ipcMain.handle("desktop:get-research-context", async () => {
    if (!latestResearchContext) await extractResearchContext();
    return latestResearchContext;
  });

  ipcMain.handle("desktop:set-research-sharing-paused", async (_event, paused) => {
    sharingPaused = Boolean(paused);
    await extractResearchContext();
    return { ok: true, sharingPaused };
  });

  ipcMain.handle("desktop:navigate-research", async (_event, url) =>
    navigateResearch(url)
  );

  ipcMain.handle("desktop:open-research-tab", async (_event, url) =>
    navigateResearch(url)
  );

  ipcMain.on("desktop:set-mode", (_event, next) => setMode(next));
  ipcMain.on("desktop:navigate-research-chrome", (_event, url) => {
    void navigateResearch(url);
  });
  ipcMain.on("desktop:set-research-sharing-paused", (_event, paused) => {
    sharingPaused = Boolean(paused);
    void extractResearchContext();
  });
  ipcMain.on("desktop:research-nav", (_event, action) => {
    if (!researchView) return;
    const wc = researchView.webContents;
    const history = wc.navigationHistory;
    if (action === "back") {
      if (history?.canGoBack?.()) history.goBack();
      else if (typeof wc.canGoBack === "function" && wc.canGoBack()) wc.goBack();
    }
    if (action === "forward") {
      if (history?.canGoForward?.()) history.goForward();
      else if (typeof wc.canGoForward === "function" && wc.canGoForward()) wc.goForward();
    }
    if (action === "reload") wc.reload();
  });
}

app.whenReady().then(() => {
  // Keep research sessions from sharing cookies with the platform origin by default.
  void session.defaultSession;
  registerIpc();
  createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
