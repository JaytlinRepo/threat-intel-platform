/**
 * Public download paths for Intellescope Desktop installers.
 * Override with DESKTOP_DOWNLOAD_MAC_URL / DESKTOP_DOWNLOAD_WINDOWS_URL when
 * artifacts live on a CDN or GitHub Releases.
 *
 * Gated by `desktopDownloadsEnabled()` — off on production unless opted in.
 */

export { desktopDownloadsEnabled } from "./downloads-enabled";

export const DESKTOP_DOWNLOAD_MAC_PATH = "/downloads/Intellescope-mac.dmg";
export const DESKTOP_DOWNLOAD_WINDOWS_PATH =
  "/downloads/Intellescope-windows-setup.exe";

export function desktopDownloadHref(platform: "mac" | "windows"): string {
  if (platform === "mac") {
    return process.env.DESKTOP_DOWNLOAD_MAC_URL?.trim() || DESKTOP_DOWNLOAD_MAC_PATH;
  }
  return (
    process.env.DESKTOP_DOWNLOAD_WINDOWS_URL?.trim() || DESKTOP_DOWNLOAD_WINDOWS_PATH
  );
}
