// Dismissible first-run teaching cards — persisted in localStorage per surface.
// Keys are namespaced so production can later sync dismiss state to the user
// profile without changing call sites.

export const TEACHING_KEYS = {
  liveDashboard: "tg:teach:dashboards-live",
  indicatorsList: "tg:teach:workbench-indicators",
  indicatorDetail: "tg:teach:indicator-detail",
  search: "tg:teach:workbench-search",
} as const;

export type TeachingKey = (typeof TEACHING_KEYS)[keyof typeof TEACHING_KEYS];

export function isTeachingDismissed(key: TeachingKey): boolean {
  if (typeof window === "undefined") return true;
  try {
    return window.localStorage.getItem(key) === "dismissed";
  } catch {
    return true;
  }
}

export function dismissTeaching(key: TeachingKey): void {
  try {
    window.localStorage.setItem(key, "dismissed");
  } catch {
    /* private mode */
  }
}

/** Reset a teaching card — useful for demos and tests. */
export function resetTeaching(key: TeachingKey): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    /* private mode */
  }
}

export function resetAllTeaching(): void {
  for (const key of Object.values(TEACHING_KEYS)) {
    resetTeaching(key);
  }
}
