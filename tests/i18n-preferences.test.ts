import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadLocale, saveLocale } from "@/lib/i18n/preferences";
import { DEFAULT_LOCALE } from "@/lib/i18n/locales";

describe("locale preferences", () => {
  const storage = new Map<string, string>();

  beforeEach(() => {
    storage.clear();
    const localStorage = {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => {
        storage.set(key, value);
      },
      removeItem: (key: string) => {
        storage.delete(key);
      },
    };
    vi.stubGlobal("window", { localStorage });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("defaults to English when unset", () => {
    expect(loadLocale()).toBe(DEFAULT_LOCALE);
  });

  it("persists a supported locale", () => {
    saveLocale("es");
    expect(loadLocale()).toBe("es");
    saveLocale("fr");
    expect(loadLocale()).toBe("fr");
  });

  it("falls back to English for invalid stored values", () => {
    storage.set("tip:locale", "de");
    expect(loadLocale()).toBe(DEFAULT_LOCALE);
  });
});
