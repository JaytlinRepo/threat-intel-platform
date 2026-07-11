/** Client-safe Lookup welcome flags — no email/DB imports. */

export const LOOKUP_WELCOME_STORAGE_KEY = "tip:lookup-welcome:v1";

export function isLookupWelcomeDismissed(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(LOOKUP_WELCOME_STORAGE_KEY) === "dismissed";
  } catch {
    return false;
  }
}

export function dismissLookupWelcome(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LOOKUP_WELCOME_STORAGE_KEY, "dismissed");
  } catch {
    // ignore quota / private mode
  }
}

export function shouldShowLookupWelcome(searchParams: {
  get(name: string): string | null;
}): boolean {
  if (isLookupWelcomeDismissed()) return false;
  return searchParams.get("welcome") === "1";
}
