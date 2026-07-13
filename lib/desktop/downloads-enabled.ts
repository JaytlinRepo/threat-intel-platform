/**
 * Public desktop installer downloads (landing page + /downloads/*).
 * Off on production by default — opt in with DESKTOP_DOWNLOADS_ENABLED=1.
 */
export function desktopDownloadsEnabled(): boolean {
  const explicit = process.env.DESKTOP_DOWNLOADS_ENABLED?.trim();
  if (explicit === "1") return true;
  if (explicit === "0") return false;
  return process.env.INTELLESCOPE_ENV?.trim().toLowerCase() !== "production";
}
