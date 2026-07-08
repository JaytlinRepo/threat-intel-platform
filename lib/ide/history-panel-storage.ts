export const HISTORY_PANEL_STORAGE_PREFIX = "tip:ide-history-panel";

export function historyPanelStorageKey(userId: string | undefined): string {
  return `${HISTORY_PANEL_STORAGE_PREFIX}:${userId ?? "anonymous"}`;
}

export function loadHistoryPanelOpen(userId: string | undefined): boolean {
  if (typeof window === "undefined") return true;
  try {
    const raw = window.localStorage.getItem(historyPanelStorageKey(userId));
    if (raw === null) return true;
    return raw === "1";
  } catch {
    return true;
  }
}

export function saveHistoryPanelOpen(userId: string | undefined, open: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(historyPanelStorageKey(userId), open ? "1" : "0");
  } catch {
    // ignore quota
  }
}
