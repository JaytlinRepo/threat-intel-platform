import { afterEach, describe, expect, it } from "vitest";
import {
  buildLookupLedgeredVerdict,
  recordLookupVerdictSnapshot,
  utcDayBucket,
} from "@/lib/outcome-ledger/lookup-snapshot";
import { isOutcomeLedgerLiveEnabled } from "@/lib/outcome-ledger/live-config";
import { InMemoryOutcomeLedgerRepository } from "@/lib/outcome-ledger/repository";
import { formatBucketReliabilityHint } from "@/lib/outcome-ledger/reliability-hint";
import type { LookupSessionWithVerdict } from "@/lib/ide/lookup-repository";
import type { LabeledOutcome } from "@/lib/outcome-ledger/ledger";
import { makeEvidence, makeSource, makeVerdict } from "./fixtures";
import { DEFAULT_SCORING_PARAMS } from "@/lib/scoring-params";

function makeLookupView(
  over: Partial<LookupSessionWithVerdict> = {}
): LookupSessionWithVerdict {
  const verdict = makeVerdict({
    score: 420,
    scoringParams: DEFAULT_SCORING_PARAMS,
  });
  return {
    id: "ls_live_1",
    indicatorType: "ip",
    value: "45.148.10.143",
    normalizedValue: "45.148.10.143",
    enrichment: null,
    brief: null,
    mitreTechniqueIds: [],
    inferredActivityClass: "c2",
    notes: null,
      analystOutcome: null,
    lastManualEnrichmentAt: null,
    createdAt: "2026-07-01T00:00:00.000Z",
    lastViewedAt: "2026-07-01T00:00:00.000Z",
    verdict,
    verdictEvidence: [
      makeEvidence({
        id: "ev_vt",
        sourceId: "src_vt",
        claimType: "reputation_assertion",
        signal: "supporting",
        claimValue: "VirusTotal: 8 malicious · 0 suspicious · 83 harmless (91 engines)",
      }),
      makeEvidence({
        id: "ev_oracle",
        sourceId: "src_blocklist",
        claimType: "reputation_assertion",
        signal: "supporting",
      }),
    ],
    verdictSources: [makeSource({ id: "src_vt", name: "VirusTotal" })],
    verdictChip: {
      score: 420,
      uncertaintyLow: 300,
      uncertaintyHigh: 520,
      completeness: 0.6,
      confidence: 0.55,
      severity: "medium",
    },
    traits: [],
    tags: [],
    intelProfile: null,
    glanceWhy: null,
    ...over,
  };
}

describe("utcDayBucket", () => {
  it("truncates to UTC midnight", () => {
    const bucket = utcDayBucket(new Date("2026-07-22T18:45:00.000Z"));
    expect(bucket.toISOString()).toBe("2026-07-22T00:00:00.000Z");
  });
});

describe("buildLookupLedgeredVerdict", () => {
  it("packages the analyst-facing score and strips oracle evidence from the snapshot", () => {
    const view = makeLookupView();
    const ledgered = buildLookupLedgeredVerdict("tenant_lookup", view, utcDayBucket());
    expect(ledgered).not.toBeNull();
    expect(ledgered!.tenantId).toBe("tenant_lookup");
    expect(ledgered!.indicatorId).toBe("ls_live_1");
    expect(ledgered!.value).toBe("45.148.10.143");
    expect(ledgered!.score).toBe(420);
    expect(ledgered!.bucket).toBe("medium");
    expect(ledgered!.confidence).toBe(0.55);
    expect(ledgered!.sourceCount).toBe(1);
    expect(ledgered!.evidenceSnapshot).toEqual([
      "src_vt:reputation_assertion:supporting",
    ]);
    expect(ledgered!.evidenceSnapshot?.some((row) => row.includes("src_blocklist"))).toBe(
      false
    );
  });

  it("returns null when there is no verdict", () => {
    expect(
      buildLookupLedgeredVerdict("tenant_lookup", makeLookupView({ verdict: null }))
    ).toBeNull();
  });
});

describe("recordLookupVerdictSnapshot", () => {
  it("writes through the repository", async () => {
    const repo = new InMemoryOutcomeLedgerRepository();
    const view = makeLookupView();
    const result = await recordLookupVerdictSnapshot("tenant_lookup", view, repo);
    expect(result.recorded).toBe(1);
    const counts = await repo.count();
    expect(counts.total).toBe(1);
  });
});

describe("isOutcomeLedgerLiveEnabled", () => {
  const prevLive = process.env.OUTCOME_LEDGER_LIVE;
  const prevPersist = process.env.USE_PERSISTENCE;

  afterEach(() => {
    if (prevLive === undefined) delete process.env.OUTCOME_LEDGER_LIVE;
    else process.env.OUTCOME_LEDGER_LIVE = prevLive;
    if (prevPersist === undefined) delete process.env.USE_PERSISTENCE;
    else process.env.USE_PERSISTENCE = prevPersist;
  });

  it("defaults off until explicitly enabled", () => {
    delete process.env.OUTCOME_LEDGER_LIVE;
    delete process.env.USE_PERSISTENCE;
    expect(isOutcomeLedgerLiveEnabled()).toBe(false);
    process.env.USE_PERSISTENCE = "0";
    expect(isOutcomeLedgerLiveEnabled()).toBe(false);
  });

  it("respects explicit OFF/ON", () => {
    process.env.OUTCOME_LEDGER_LIVE = "0";
    expect(isOutcomeLedgerLiveEnabled()).toBe(false);
    process.env.OUTCOME_LEDGER_LIVE = "1";
    expect(isOutcomeLedgerLiveEnabled()).toBe(true);
  });
});

describe("formatBucketReliabilityHint", () => {
  function labeled(bucket: "low" | "medium" | "high", disposition: "confirmed_malicious" | "confirmed_benign"): LabeledOutcome {
    return {
      verdict: {
        tenantId: "",
        indicatorId: "x",
        value: "",
        type: "ip",
        scoredAt: "2026-01-01T00:00:00.000Z",
        score: bucket === "low" ? 50 : bucket === "medium" ? 350 : 700,
        bucket,
        confidence: 0.5,
        sourceCount: 1,
        pinnedParams: DEFAULT_SCORING_PARAMS,
      },
      outcome: {
        indicatorId: "x",
        disposition,
        revealingSources: [],
      },
    };
  }

  it("stays silent below the min-sample gate", () => {
    const rows = Array.from({ length: 5 }, () =>
      labeled("medium", "confirmed_malicious")
    );
    expect(formatBucketReliabilityHint("medium", rows)).toBeNull();
  });

  it("surfaces oracle agreement once enough samples exist", () => {
    const rows = [
      ...Array.from({ length: 18 }, () => labeled("medium", "confirmed_malicious")),
      ...Array.from({ length: 2 }, () => labeled("medium", "confirmed_benign")),
    ];
    const hint = formatBucketReliabilityHint("medium", rows, { minSamples: 20 });
    expect(hint).not.toBeNull();
    expect(hint!.reliability).toBe(0.9);
    expect(hint!.line).toMatch(/Medium/);
    expect(hint!.line).toMatch(/90%/);
    expect(hint!.line).toMatch(/20 labeled/);
  });
});
