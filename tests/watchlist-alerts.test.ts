import { describe, expect, it } from "vitest";
import { EMPTY_QUERY } from "@/lib/search-query";
import {
  collectWatchlistQueueHits,
  watchlistNewMatches,
  watchlistQueryMatches,
} from "@/lib/watchlist-alerts";
import { visibleByScope } from "@/lib/saved-searches";
import type { Evidence, Indicator, SavedSearch, Source, Watchlist } from "@/lib/types";

const SOURCES: Record<string, Source> = {
  src_feed: {
    id: "src_feed",
    name: "Feed",
    category: "feed",
    reliability: 0.8,
    agreementWith: [],
    independentDimension: "vendor",
    description: "",
  },
};

const INDICATORS: Indicator[] = [
  {
    id: "ind_c2",
    type: "ip",
    value: "203.0.113.10",
    state: "published",
    createdAt: "2026-06-01T00:00:00.000Z",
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
    id: "ind_old",
    type: "ip",
    value: "198.51.100.1",
    state: "published",
    createdAt: "2026-01-01T00:00:00.000Z",
    submittedBy: "u_priya",
    sensitivity: "TLP:AMBER",
    activityClass: "unknown",
    tags: [],
    threatGroupIds: [],
    campaignIds: [],
    internalObservation: false,
    isMassScanner: false,
  },
];

const EVIDENCE: Evidence[] = [
  {
    id: "ev_c2",
    subjectId: "ind_c2",
    subjectKind: "indicator",
    claimType: "reputation_assertion",
    claimValue: "malicious",
    sourceId: "src_feed",
    sourceConfidence: 0.9,
    observedAt: "2026-06-01T00:00:00.000Z",
    assertedAt: "2026-06-01T00:00:00.000Z",
    isTransitive: false,
    chainOfCustody: [],
    signal: "supporting",
  },
];

const SAVED_SEARCH: SavedSearch = {
  id: "ss_c2",
  name: "C2 IPs",
  scope: "team",
  createdBy: "u_kira",
  createdAt: "2026-01-01T00:00:00.000Z",
  query: {
    ...EMPTY_QUERY,
    types: ["ip"],
    activities: ["c2"],
  },
};

const QUERY_WATCHLIST: Watchlist = {
  id: "wl_alert",
  name: "C2 alert",
  scope: "team",
  values: [],
  savedSearchId: "ss_c2",
  matchThresholdScore: 400,
  lastAcknowledgedAt: "2026-05-15T00:00:00.000Z",
  createdBy: "u_kira",
  createdAt: "2026-05-01T00:00:00.000Z",
};

describe("visibleByScope", () => {
  it("shows team items to every analyst and personal items only to creator", () => {
    const items = [
      { id: "a", scope: "team" as const, createdBy: "u_kira" },
      { id: "b", scope: "personal" as const, createdBy: "u_kira" },
      { id: "c", scope: "personal" as const, createdBy: "u_priya" },
    ];
    expect(visibleByScope(items, "u_priya").map((item) => item.id)).toEqual(["a", "c"]);
  });
});

describe("query watchlists", () => {
  it("matches indicators from saved search with score floor", () => {
    const matches = watchlistQueryMatches(
      QUERY_WATCHLIST,
      INDICATORS,
      EVIDENCE,
      SOURCES,
      [SAVED_SEARCH]
    );
    expect(matches.map((indicator) => indicator.id)).toEqual(["ind_c2"]);
  });

  it("returns only indicators created after acknowledgement", () => {
    const matches = watchlistNewMatches(
      QUERY_WATCHLIST,
      INDICATORS,
      EVIDENCE,
      SOURCES,
      [SAVED_SEARCH]
    );
    expect(matches.map((indicator) => indicator.id)).toEqual(["ind_c2"]);
  });

  it("collects queue hits for visible query watchlists", () => {
    const hits = collectWatchlistQueueHits({
      watchlists: [QUERY_WATCHLIST],
      savedSearches: [SAVED_SEARCH],
      indicators: INDICATORS,
      evidence: EVIDENCE,
      sources: SOURCES,
      userId: "u_priya",
      newOnly: true,
    });
    expect(hits).toHaveLength(1);
    expect(hits[0]?.indicator.id).toBe("ind_c2");
    expect(hits[0]?.watchlistName).toBe("C2 alert");
  });
});
