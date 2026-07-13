# Desktop installers (served from the landing page)

Place release artifacts here after `npm run desktop:dist`:

| Landing link | File to place here |
|--------------|--------------------|
| `/downloads/Intellescope-mac.dmg` | Copy the macOS `.dmg` from `desktop/release/` (rename if needed) |
| `/downloads/Intellescope-windows-setup.exe` | Copy the Windows NSIS installer from `desktop/release/` |

Public downloads are **off when `INTELLESCOPE_ENV=production`** (landing section
hidden; `/downloads/*` returns 404). Opt in with `DESKTOP_DOWNLOADS_ENABLED=1`.
Installer binaries are also excluded from Docker images via `.dockerignore`.

Optional env overrides (CDN / GitHub Releases):

- `DESKTOP_DOWNLOAD_MAC_URL`
- `DESKTOP_DOWNLOAD_WINDOWS_URL`
- `DESKTOP_DOWNLOADS_ENABLED` (`1` / `0`)
