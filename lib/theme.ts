/**
 * Product theme preference — Light | Dark.
 * Default is light until the user chooses; then the choice is persisted on
 * this device (cookie + localStorage) and, when signed in, on the account.
 */

export type Theme = "light" | "dark";

export const THEME_STORAGE_KEY = "intellescope-theme";
export const THEME_COOKIE_NAME = "intellescope-theme";
export const DEFAULT_THEME: Theme = "light";

export function parseTheme(value: string | null | undefined): Theme | null {
  if (value === "light" || value === "dark") return value;
  return null;
}

export function themeFromDocument(): Theme {
  if (typeof document === "undefined") return DEFAULT_THEME;
  if (document.documentElement.classList.contains("light")) return "light";
  return "dark";
}

/** Cookie + localStorage so the FOUC boot script and React stay aligned. */
export function persistTheme(theme: Theme): void {
  if (typeof document === "undefined") return;
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    /* private mode */
  }
  const maxAge = 60 * 60 * 24 * 365;
  document.cookie = `${THEME_COOKIE_NAME}=${theme}; path=/; max-age=${maxAge}; SameSite=Lax`;
}

export function readStoredTheme(): Theme {
  if (typeof document === "undefined") return DEFAULT_THEME;
  try {
    const fromStorage = parseTheme(localStorage.getItem(THEME_STORAGE_KEY));
    if (fromStorage) return fromStorage;
  } catch {
    /* private mode */
  }
  const match = document.cookie.match(
    new RegExp(`(?:^|; )${THEME_COOKIE_NAME}=(light|dark)(?:;|$)`)
  );
  return parseTheme(match?.[1]) ?? DEFAULT_THEME;
}

export function applyThemeClass(theme: Theme): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.classList.remove("light", "dark");
  root.classList.add(theme);
  root.style.colorScheme = theme;
}

/** Inline boot script — keep in sync with THEME_* constants above. */
export const THEME_BOOT_SCRIPT = `(function(){try{var k=${JSON.stringify(THEME_STORAGE_KEY)};var c=${JSON.stringify(THEME_COOKIE_NAME)};var t=null;try{t=localStorage.getItem(k)}catch(e){}if(t!=="light"&&t!=="dark"){var m=document.cookie.match(new RegExp("(?:^|; )"+c+"=(light|dark)(?:;|$)"));t=m?m[1]:null}if(t!=="light"&&t!=="dark")t="light";var r=document.documentElement;r.classList.remove("light","dark");r.classList.add(t);r.style.colorScheme=t}catch(e){document.documentElement.classList.add("light")}})();`;
