import { describe, expect, it } from "vitest";
import type { Bucket } from "@/lib/types";
import type { LabeledOutcome, LedgeredVerdict, OutcomeDisposition } from "@/lib/outcome-ledger/ledger";
import {
  deriveBucketReliability,
  proposeCalibrationUpdate,
} from "@/lib/outcome-ledger/calibrate-from-ledger";
import { selectBlindSpotSample } from "@/lib/outcome-ledger/blind-spot-sampler";
import { LiveOracleFeed, NULL_ORACLE_DEPS } from "@/lib/outcome-ledger/oracle-feed-live";

function lv(id: string, bucket: Bucket, scoredAt = "2026-03-01T00:00:00.000Z"): LedgeredVerdict {
  return {
    tenantId: "t",
    indicatorId: id,
    value: id,
    type: "ip",
    scoredAt,
    score: bucket === "low" ? 5 : bucket === "medium" ? 300 : bucket === "high" ? 600 : 950,
    bucket,
    confidence: 0.5,
    sourceCount: 2,
    pinnedParams: {} as never,
  };
}
function labeled(id: string, bucket: Bucket, disposition: OutcomeDisposition): LabeledOutcome {
  return {
    verdict: lv(id, bucket),
    outcome: { indicatorId: id, disposition, revealingSources: ["src_x"] },
  };
}

describe("deriveBucketReliability + proposeCalibrationUpdate", () => {
  it("computes observed per-bucket reliability from real labels", () => {
    const set: LabeledOutcome[] = [
      // low: expect benign. 3 benign (correct) + 1 malicious (a blind spot) = 0.75
      labeled("l1", "low", "confirmed_benign"),
      labeled("l2", "low", "confirmed_benign"),
      labeled("l3", "low", "confirmed_benign"),
      labeled("l4", "low", "confirmed_malicious"),
      // critical: expect malicious. 2/2 correct = 1.0
      labeled("c1", "critical", "confirmed_malicious"),
      labeled("c2", "critical", "confirmed_malicious"),
    ];
    const rel = deriveBucketReliability(set);
    expect(rel.find((r) => r.bucket === "low")?.reliability).toBeCloseTo(0.75);
    expect(rel.find((r) => r.bucket === "critical")?.reliability).toBe(1);
    expect(rel.find((r) => r.bucket === "high")?.reliability).toBeNull();
  });

  it("gates the proposal on a minimum sample size (never proposes on thin data)", () => {
    const thin = [labeled("l1", "low", "confirmed_benign")];
    expect(proposeCalibrationUpdate(thin, { minSamplesPerBucket: 50 }).actionable).toBe(false);

    const enough: LabeledOutcome[] = Array.from({ length: 4 }, (_, i) =>
      labeled(`l${i}`, "low", "confirmed_benign")
    );
    const prop = proposeCalibrationUpdate(enough, { minSamplesPerBucket: 3 });
    expect(prop.actionable).toBe(true);
    expect(prop.proposedBucketCalibration.low).toBe(1);
  });
});

describe("selectBlindSpotSample", () => {
  const matured = "2026-03-01T00:00:00.000Z";
  const fresh = "2026-06-14T00:00:00.000Z";
  const now = new Date("2026-06-20T00:00:00.000Z");
  const verdicts = [
    lv("low_old_1", "low", matured),
    lv("low_old_2", "low", matured),
    lv("low_fresh", "low", fresh), // not matured
    lv("med_old", "medium", matured), // not low
  ];

  it("only samples low-bucket, matured verdicts, is deterministic, and respects rate", () => {
    const all = selectBlindSpotSample(verdicts, { rate: 1, now, maturationDays: 14 });
    expect(all.map((v) => v.indicatorId).sort()).toEqual(["low_old_1", "low_old_2"]);
    expect(selectBlindSpotSample(verdicts, { rate: 0, now })).toHaveLength(0);
    // deterministic
    const a = selectBlindSpotSample(verdicts, { rate: 0.5, now, salt: "w1" });
    const b = selectBlindSpotSample(verdicts, { rate: 0.5, now, salt: "w1" });
    expect(a.map((v) => v.indicatorId)).toEqual(b.map((v) => v.indicatorId));
  });
});

describe("LiveOracleFeed", () => {
  const ref = { indicatorId: "i1", value: "1.2.3.4", type: "ip" as const };
  const at = new Date("2026-03-10T00:00:00.000Z");

  it("confirms malicious with precedence over benign", async () => {
    const feed = new LiveOracleFeed({
      confirmMalicious: async () => ({ source: "src_cisa_kev", at }),
      confirmBenign: async () => ({ source: "src_toplist", at }),
    });
    const out = await feed.lookup(ref, new Date());
    expect(out?.disposition).toBe("confirmed_malicious");
    expect(out?.revealingSources).toEqual(["src_cisa_kev"]);
  });

  it("falls back to benign, and returns null when nothing confirms (default no-op)", async () => {
    const benignOnly = new LiveOracleFeed({
      confirmMalicious: async () => null,
      confirmBenign: async () => ({ source: "src_riot", at }),
    });
    expect((await benignOnly.lookup(ref, new Date()))?.disposition).toBe("confirmed_benign");
    const nul = new LiveOracleFeed(NULL_ORACLE_DEPS);
    expect(await nul.lookup(ref, new Date())).toBeNull();
  });
});
