import { describe, expect, it } from "vitest";
import {
  collectWatchlistValues,
  isWatchlistAwareKind,
  mergeWatchlistConfig,
  watchlistSyncSummary,
} from "@/lib/watchlist-connectors";
import type { Watchlist } from "@/lib/types";

const WATCHLISTS: Watchlist[] = [
  {
    id: "wl_1",
    name: "Volt Typhoon",
    values: ["203.0.113.77", "evil.example.com", "not-an-ip"],
    createdBy: "u_priya",
    createdAt: "2026-01-01T00:00:00.000Z",
  },
  {
    id: "wl_2",
    name: "Dupes",
    values: ["203.0.113.77"],
    createdBy: "u_priya",
    createdAt: "2026-01-02T00:00:00.000Z",
  },
];

describe("watchlist-connectors", () => {
  it("identifies watchlist-aware kinds", () => {
    expect(isWatchlistAwareKind("greynoise")).toBe(true);
    expect(isWatchlistAwareKind("virustotal")).toBe(true);
    expect(isWatchlistAwareKind("mandiant")).toBe(false);
  });

  it("dedupes values across watchlists", () => {
    expect(collectWatchlistValues(WATCHLISTS)).toEqual([
      "203.0.113.77",
      "evil.example.com",
      "not-an-ip",
    ]);
  });

  it("merges IPs into GreyNoise config", () => {
    const cfg = mergeWatchlistConfig("greynoise", { apiKey: "k" }, WATCHLISTS);
    expect(cfg.watchlistIps).toEqual(["203.0.113.77"]);
  });

  it("merges all values into VirusTotal config", () => {
    const cfg = mergeWatchlistConfig("virustotal", { apiKey: "k" }, WATCHLISTS);
    expect(cfg.watchlist).toEqual(["203.0.113.77", "evil.example.com", "not-an-ip"]);
  });

  it("summarizes GreyNoise sync scope", () => {
    expect(watchlistSyncSummary("greynoise", WATCHLISTS)).toEqual({
      watchlistCount: 2,
      valueCount: 3,
      ipCount: 1,
    });
  });
});
