import { describe, expect, it, vi } from "vitest";
import {
  historyPanelStorageKey,
  loadHistoryPanelOpen,
  saveHistoryPanelOpen,
} from "@/lib/ide/history-panel-storage";

describe("history panel storage", () => {
  it("builds a per-user storage key", () => {
    expect(historyPanelStorageKey("user-1")).toBe("tip:ide-history-panel:user-1");
    expect(historyPanelStorageKey(undefined)).toBe("tip:ide-history-panel:anonymous");
  });

  it("defaults to open when nothing is stored", () => {
    const storage = new Map<string, string>();
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (key: string) => storage.get(key) ?? null,
        setItem: (key: string, value: string) => {
          storage.set(key, value);
        },
      },
    });

    expect(loadHistoryPanelOpen("user-1")).toBe(true);
  });

  it("persists open and closed preferences", () => {
    const storage = new Map<string, string>();
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (key: string) => storage.get(key) ?? null,
        setItem: (key: string, value: string) => {
          storage.set(key, value);
        },
      },
    });

    saveHistoryPanelOpen("user-1", false);
    expect(loadHistoryPanelOpen("user-1")).toBe(false);

    saveHistoryPanelOpen("user-1", true);
    expect(loadHistoryPanelOpen("user-1")).toBe(true);
  });

  it("isolates preferences per user", () => {
    const storage = new Map<string, string>();
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (key: string) => storage.get(key) ?? null,
        setItem: (key: string, value: string) => {
          storage.set(key, value);
        },
      },
    });

    saveHistoryPanelOpen("user-a", false);
    saveHistoryPanelOpen("user-b", true);

    expect(loadHistoryPanelOpen("user-a")).toBe(false);
    expect(loadHistoryPanelOpen("user-b")).toBe(true);
  });
});
