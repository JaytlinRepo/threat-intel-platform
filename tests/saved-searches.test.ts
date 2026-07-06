import { describe, expect, it } from "vitest";
import {
  cloneQuery,
  isQueryEmpty,
  normalizeWatchlistValue,
  parseWatchlistInput,
  savedSearchHref,
  toStructuredQuery,
  watchlistMatches,
} from "@/lib/saved-searches";
import { EMPTY_QUERY } from "@/lib/search-query";
import { REF } from "@/lib/reference-iocs";
import type { Indicator, Watchlist } from "@/lib/types";

const INDICATORS: Indicator[] = [
  {
    id: "ind_1",
    type: "ip",
    value: "203.0.113.77",
    state: "published",
    createdAt: "2026-01-01T00:00:00.000Z",
    submittedBy: "u_priya",
    sensitivity: "TLP:AMBER",
    activityClass: "c2",
    tags: [],
    threatGroupIds: [],
    campaignIds: [],
    internalObservation: false,
    isMassScanner: false,
  },
  {
    id: "ind_2",
    type: "domain",
    value: REF.nobeliumPhishDomain,
    state: "published",
    createdAt: "2026-01-02T00:00:00.000Z",
    submittedBy: "u_priya",
    sensitivity: "TLP:AMBER",
    activityClass: "phishing_infrastructure",
    tags: [],
    threatGroupIds: [],
    campaignIds: [],
    internalObservation: true,
    isMassScanner: false,
  },
];

describe("saved search helpers", () => {
  it("round-trips structured queries", () => {
    const q = {
      ...EMPTY_QUERY,
      types: ["ip" as const],
      internalOnly: true,
      scoreMin: 500,
    };
    expect(toStructuredQuery(cloneQuery(q))).toEqual(q);
  });

  it("detects empty queries", () => {
    expect(isQueryEmpty(cloneQuery(EMPTY_QUERY))).toBe(true);
    expect(isQueryEmpty(cloneQuery({ ...EMPTY_QUERY, types: ["ip"] }))).toBe(false);
  });

  it("builds href from natural language when present", () => {
    const href = savedSearchHref({
      id: "ss_1",
      name: "Test",
      scope: "personal",
      createdBy: "u_priya",
      createdAt: "2026-01-01T00:00:00.000Z",
      naturalLanguage: "internally observed last 24h",
      query: { ...EMPTY_QUERY },
    });
    expect(href).toBe("/workbench/indicators?q=internally%20observed%20last%2024h");
  });
});

describe("watchlist helpers", () => {
  it("normalizes defanged domains", () => {
    expect(normalizeWatchlistValue("evil[.]example[.]com")).toBe("evil.example.com");
  });

  it("parses line-oriented input", () => {
    expect(parseWatchlistInput("# comment\n\n203.0.113.1\nevil.example.com\n")).toEqual([
      "203.0.113.1",
      "evil.example.com",
    ]);
  });

  it("matches inventory by normalized value", () => {
    const wl: Watchlist = {
      id: "wl_1",
      name: "Test",
      values: ["203.0.113.77", REF.nobeliumPhishDomain],
      createdBy: "u_priya",
      createdAt: "2026-01-01T00:00:00.000Z",
    };
    const matches = watchlistMatches(wl, INDICATORS);
    expect(matches).toHaveLength(2);
    expect(matches.map((m) => m.id)).toEqual(["ind_1", "ind_2"]);
  });
});
