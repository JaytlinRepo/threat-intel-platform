# Intellescope Desktop

Enterprise desktop shell with an **agent-readable research browser**.

App icon uses the Intellescope globe mark (`public/brand/globe-mark.png` → `icons/`).

## What it is

- **Platform** pane: your existing enterprise web app (`/home` by default)
- **Research** pane: in-app browser the investigation agent can read (URL, title, selection, capped extract)
- **Confirm-to-act**: agent may propose `Open in research browser` — you approve before navigation
- **Pause agent share**: stop sending research-tab content to the agent

Lookup-only seats are not a target for this shell; load the enterprise app URL.

## Prerequisites

1. Enterprise app running locally (`npm run dev:fast` in the repo root → `http://localhost:3001`)
2. Node.js 20+

## Setup

```bash
cd desktop
npm install
npm run dev
```

Optional env:

| Variable | Default | Purpose |
|----------|---------|---------|
| `INTELLESCOPE_DESKTOP_URL` | `http://localhost:3001/home` | Platform webview URL |
| `INTELLESCOPE_RESEARCH_HOME` | CISA KEV catalog | Initial research tab |

Production example:

```bash
INTELLESCOPE_DESKTOP_URL=https://app.intellescope.io/home npm start
```

## Package installers

```bash
cd desktop
npm run dist
```

Outputs under `desktop/release/`. For the public landing page downloads, copy/rename:

- macOS `.dmg` → `public/downloads/Intellescope-mac.dmg`
- Windows NSIS `.exe` → `public/downloads/Intellescope-windows-setup.exe`

Or set `DESKTOP_DOWNLOAD_MAC_URL` / `DESKTOP_DOWNLOAD_WINDOWS_URL` to CDN or GitHub Release URLs.

## Agent bridge

The platform webview exposes `window.intellescopeDesktop` (see `lib/desktop/bridge.ts`). The enterprise agent includes shared research-tab material in context and can propose `browser_navigate` actions.
