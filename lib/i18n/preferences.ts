import { DEFAULT_LOCALE, normalizeLocale, type SupportedLocale } from "./locales";

const STORAGE_KEY = "tip:locale";

export function loadLocale(): SupportedLocale {
  if (typeof window === "undefined") return DEFAULT_LOCALE;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return normalizeLocale(raw);
  } catch {
    return DEFAULT_LOCALE;
  }
}

export function saveLocale(locale: SupportedLocale): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEY, locale);
}
