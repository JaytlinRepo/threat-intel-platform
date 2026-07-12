# Desktop installers (served from the landing page)

Place release artifacts here after `npm run desktop:dist`:

| Landing link | File to place here |
|--------------|--------------------|
| `/downloads/Intellescope-mac.dmg` | Copy the macOS `.dmg` from `desktop/release/` (rename if needed) |
| `/downloads/Intellescope-windows-setup.exe` | Copy the Windows NSIS installer from `desktop/release/` |

Optional env overrides (CDN / GitHub Releases):

- `DESKTOP_DOWNLOAD_MAC_URL`
- `DESKTOP_DOWNLOAD_WINDOWS_URL`
