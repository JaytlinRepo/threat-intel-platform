import { describe, expect, it, vi } from "vitest";
import {
  bulkCollectionNeedsSessionHydration,
  bulkCollectionsStorageKey,
  loadSavedBulkCollections,
  parsePersistedBulkCollections,
  reviveBulkCollection,
  saveSavedBulkCollections,
  stripBulkCollectionForStorage,
  type SavedBulkCollection,
} from "@/lib/ide/bulk-collections-storage";

const sampleCollection: SavedBulkCollection = {
  id: "tab-1",
  createdAt: "2026-07-07T12:00:00.000Z",
  title: "Phishing wave",
  customTitle: "Phishing wave",
  succeeded: 1,
  failed: 0,
  results: [
    {
      line: 1,
      value: "evil.example",
      sessionId: "session-1",
      normalizedValue: "evil.example",
      indicatorType: "domain",
      headline: "Suspicious domain",
      session: { id: "session-1" } as never,
    },
  ],
};

describe("bulk collections storage", () => {
  it("builds a per-user storage key", () => {
    expect(bulkCollectionsStorageKey("user-1")).toBe("tip:ide-bulk-collections:user-1");
    expect(bulkCollectionsStorageKey(undefined)).toBe("tip:ide-bulk-collections:anonymous");
  });

  it("strips embedded sessions before persisting", () => {
    const persisted = stripBulkCollectionForStorage(sampleCollection);
    expect(persisted).not.toBeNull();
    expect(persisted!.results[0]).not.toHaveProperty("session");
    expect(persisted!.results[0]?.sessionId).toBe("session-1");
  });

  it("skips collections that only have pending rows", () => {
    expect(
      stripBulkCollectionForStorage({
        ...sampleCollection,
        results: [{ line: 1, value: "pending.example", pending: true }],
      })
    ).toBeNull();
  });

  it("revives persisted rows and recomputes summary counts", () => {
    const persisted = stripBulkCollectionForStorage(sampleCollection);
    expect(persisted).not.toBeNull();
    const revived = reviveBulkCollection(persisted!);
    expect(revived.title).toBe("Phishing wave");
    expect(revived.succeeded).toBe(1);
    expect(revived.failed).toBe(0);
    expect(revived.results[0]?.session).toBeUndefined();
  });

  it("parses stored JSON and ignores malformed entries", () => {
    const raw = JSON.stringify([
      stripBulkCollectionForStorage(sampleCollection),
      { id: "bad" },
    ]);
    expect(parsePersistedBulkCollections(raw)).toHaveLength(1);
  });

  it("detects when saved rows need session hydration", () => {
    expect(
      bulkCollectionNeedsSessionHydration([
        { line: 1, value: "evil.example", sessionId: "session-1" },
      ])
    ).toBe(true);
    expect(
      bulkCollectionNeedsSessionHydration([
        { line: 1, value: "evil.example", sessionId: "session-1", session: { id: "session-1" } as never },
      ])
    ).toBe(false);
  });

  it("loads and saves collections in localStorage", () => {
    const storage = new Map<string, string>();
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (key: string) => storage.get(key) ?? null,
        setItem: (key: string, value: string) => {
          storage.set(key, value);
        },
      },
    });

    saveSavedBulkCollections("user-1", [sampleCollection]);
    const loaded = loadSavedBulkCollections("user-1");
    expect(loaded).toHaveLength(1);
    expect(loaded[0]?.title).toBe("Phishing wave");
    expect(loaded[0]?.results[0]?.sessionId).toBe("session-1");
  });
});
