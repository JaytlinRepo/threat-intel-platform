import { afterEach, describe, expect, it, vi } from "vitest";
import { openphishAdapter, __resetOpenPhishCache } from "@/lib/connectors/openphish";
import type { AdapterContext } from "@/lib/connectors/types";
import { buildCorpusHitClaim, buildCorpusMissClaim } from "@/lib/platform-corpus/claims";
import { tryResolveCorpusEnrichment } from "@/lib/platform-corpus/resolve";
import * as repository from "@/lib/platform-corpus/repository";

vi.mock("@/lib/platform-corpus/repository", async () => {
  const actual = await vi.importActual<typeof import("@/lib/platform-corpus/repository")>(
    "@/lib/platform-corpus/repository"
  );
  return {
    ...actual,
    isCorpusFresh: vi.fn(),
    lookupCorpusMember: vi.fn(),
  };
});

const isCorpusFresh = vi.mocked(repository.isCorpusFresh);
const lookupCorpusMember = vi.mocked(repository.lookupCorpusMember);

afterEach(() => {
  vi.clearAllMocks();
  __resetOpenPhishCache();
});

describe("corpus claim builders — live adapter equivalence (OpenPhish)", () => {
  it("hit claim matches live adapter on scoring fields; only assertedAt may differ", async () => {
    const feed = [
      "https://secure-login.evil.example/verify",
      "http://paypal.phish.test/account",
    ];
    const fetchImpl = vi.fn(
      async () => new Response(feed.join("\n"), { status: 200 })
    ) as unknown as typeof fetch;

    const live = await openphishAdapter.pull({
      tenantId: "t1",
      config: { lookupType: "domain", lookupValue: "secure-login.evil.example" },
      fetch: fetchImpl,
    } as AdapterContext);

    expect(live.claims).toHaveLength(1);
    const liveClaim = live.claims[0]!;

    const snapshottedAt = new Date("2026-07-21T03:00:00.000Z");
    const corpusClaim = buildCorpusHitClaim({
      corpusId: "openphish",
      indicatorType: "domain",
      indicatorValue: "secure-login.evil.example",
      snapshottedAt,
      memberCount: 2,
      firstSeen: null,
      metadata: null,
    });

    expect(corpusClaim.claimType).toBe(liveClaim.claimType);
    expect(corpusClaim.signal).toBe(liveClaim.signal);
    expect(corpusClaim.sourceConfidence).toBe(liveClaim.sourceConfidence);
    expect(corpusClaim.indicatorValue).toBe(liveClaim.indicatorValue);
    expect(corpusClaim.assertedAt).toBe(snapshottedAt.toISOString());
    expect(corpusClaim.assertedAt).not.toBe(liveClaim.assertedAt);
  });
});

describe("tryResolveCorpusEnrichment", () => {
  it("returns a hit from a fresh corpus", async () => {
    isCorpusFresh.mockResolvedValue(true);
    lookupCorpusMember.mockResolvedValue({
      present: true,
      snapshottedAt: new Date("2026-07-21T03:00:00.000Z"),
      memberCount: 1200,
      firstSeen: null,
      metadata: null,
    });

    const result = await tryResolveCorpusEnrichment({
      kind: "openphish",
      indicatorType: "domain",
      indicatorValue: "secure-login.evil.example",
    });

    expect(result).not.toBeNull();
    expect(result!.message).toMatch(/local corpus/i);
    expect(result!.claims[0]!.claimType).toBe("reputation_assertion");
    expect(result!.claims[0]!.signal).toBe("supporting");
    expect(result!.libraryFetchedAt).toBe("2026-07-21T03:00:00.000Z");
  });

  it("returns corpus_absence with coverage metadata on miss", async () => {
    isCorpusFresh.mockResolvedValue(true);
    lookupCorpusMember.mockResolvedValue({
      present: false,
      snapshottedAt: new Date("2026-07-21T03:00:00.000Z"),
      memberCount: 42_000,
      firstSeen: null,
      metadata: null,
    });

    const result = await tryResolveCorpusEnrichment({
      kind: "openphish",
      indicatorType: "domain",
      indicatorValue: "wikipedia.org",
    });

    expect(result).not.toBeNull();
    expect(result!.status).toBe("empty");
    const miss = result!.claims[0]!;
    expect(miss.claimType).toBe("corpus_absence");
    expect(miss.signal).toBe("neutral");
    expect(miss.claimSummary).toMatch(/Not present/i);
    expect(miss.claimSummary).toMatch(/42,000/);
    expect(miss.claimSummary).toMatch(/2026-07-21T03:00:00.000Z/);
    expect(miss.hints?.tags).toContain("corpus-miss");

    // Builder contract for coverage wording
    const built = buildCorpusMissClaim({
      corpusId: "openphish",
      indicatorType: "domain",
      indicatorValue: "wikipedia.org",
      snapshottedAt: new Date("2026-07-21T03:00:00.000Z"),
      memberCount: 42_000,
    });
    expect(built.claimSummary).toBe(miss.claimSummary);
  });

  it("falls through to live adapter when every snapshot is stale", async () => {
    isCorpusFresh.mockResolvedValue(false);

    const result = await tryResolveCorpusEnrichment({
      kind: "openphish",
      indicatorType: "domain",
      indicatorValue: "secure-login.evil.example",
    });

    expect(result).toBeNull();
    expect(lookupCorpusMember).not.toHaveBeenCalled();
  });

  it("falls through when repository throws (failed ingest / no DB)", async () => {
    isCorpusFresh.mockRejectedValue(new Error("db unavailable"));

    const result = await tryResolveCorpusEnrichment({
      kind: "abuse_ch",
      indicatorType: "ip",
      indicatorValue: "1.2.3.4",
    });

    expect(result).toBeNull();
  });
});
