import { describe, it, expect } from "vitest";
import { hatchingTriageAdapter, TRIAGE_DETONATION_MARKER } from "@/lib/connectors/hatching-triage";
import { getAdapter } from "@/lib/connectors/registry";
import { computeVerdict, computeCompleteness, bucketFromScore } from "@/lib/scoring";
import { stampDetonationSummary } from "@/lib/scoring-detonation";
import { SCORE_FLOOR_HIGH } from "@/lib/scoring-assembly-adjustments";
import type { AdapterContext } from "@/lib/connectors/types";
import { makeEvidence, makeIndicator, makeSource, NOW } from "./fixtures";

const MAL_HASH = "8cbd47119356081e70fc023d3ac78af560651e7932636adeca7bec96b09e0e95";

// A Triage detonation is external enrichment (a public sandbox), not the tenant's
// own environment — so it scores as vendor evidence, mirroring VirusTotal.
const triageSource = makeSource({
  id: "src_triage",
  name: "Hatching Triage",
  category: "vendor",
  reliability: 0.75,
  independentDimension: "dynamic_sandbox",
});

/** Build a mock fetch that answers Triage's search + overview endpoints. */
function mockTriageFetch(overview: unknown, sampleId = "s-123"): typeof fetch {
  return (async (url: string | URL | Request) => {
    const u = String(url);
    if (u.includes("/api/v0/search")) {
      return new Response(JSON.stringify({ data: [{ id: sampleId }] }), { status: 200 });
    }
    if (u.includes("/overview.json")) {
      return new Response(JSON.stringify(overview), { status: 200 });
    }
    return new Response("not found", { status: 404 });
  }) as unknown as typeof fetch;
}

function ctx(over: Partial<AdapterContext> = {}): AdapterContext {
  return {
    tenantId: "t_test",
    config: { apiKey: "k", lookupValue: MAL_HASH, lookupType: "hash_sha256" },
    ...over,
  };
}

describe("hatching-triage adapter — report → sandbox_detonation claim", () => {
  it("is wired into the connector registry (the slot was previously empty)", () => {
    expect(getAdapter("hatching_triage")).toBe(hatchingTriageAdapter);
  });

  it("maps a malicious detonation into a supporting claim with family + ATT&CK", async () => {
    const overview = {
      sample: { id: "s-123", created: "2026-05-10T00:00:00.000Z" },
      analysis: { score: 10, family: ["AsyncRAT"] },
      signatures: [
        { name: "Executes dropped EXE", score: 8, ttp: ["T1059.001"] },
        { name: "Adds Run key persistence", score: 7, ttp: ["T1547.001"] },
      ],
    };
    const res = await hatchingTriageAdapter.pull(ctx({ config: { apiKey: "k", lookupValue: MAL_HASH, lookupType: "hash_sha256" }, fetch: mockTriageFetch(overview) }));
    expect(res.claims).toHaveLength(1);
    const c = res.claims[0];
    expect(c.claimType).toBe("sandbox_detonation");
    expect(c.signal).toBe("supporting");
    expect(c.claimSummary).toContain(TRIAGE_DETONATION_MARKER);
    expect(c.claimSummary).toContain("malicious");
    expect(c.claimSummary).toContain("asyncrat");
    expect(c.hints?.mitreTechniques).toEqual(["T1059.001", "T1547.001"]);
    expect(c.hints?.tags).toContain("asyncrat");
    expect(c.sourceConfidence).toBeGreaterThanOrEqual(0.8);
  });

  it("treats a CLEAN detonation as neutral, never a benign verdict", async () => {
    const overview = {
      sample: { id: "s-9", created: "2026-05-10T00:00:00.000Z" },
      analysis: { score: 1, family: [] },
      signatures: [],
    };
    const res = await hatchingTriageAdapter.pull(ctx({ fetch: mockTriageFetch(overview, "s-9") }));
    expect(res.claims).toHaveLength(1);
    expect(res.claims[0].signal).toBe("neutral");
    expect(res.claims[0].claimSummary).toContain("no malicious behavior");
  });

  it("emits no claim when the hash is unknown to Triage (miss = silence)", async () => {
    const emptySearch = (async (url: string | URL | Request) => {
      if (String(url).includes("/search")) return new Response(JSON.stringify({ data: [] }), { status: 200 });
      return new Response("nf", { status: 404 });
    }) as unknown as typeof fetch;
    const res = await hatchingTriageAdapter.pull(ctx({ fetch: emptySearch }));
    expect(res.claims).toHaveLength(0);
  });

  it("ignores non-hash targets — there is nothing to detonate for an IP/domain", async () => {
    const res = await hatchingTriageAdapter.pull(
      ctx({ config: { apiKey: "k", lookupValue: "203.0.113.10", lookupType: "ip" }, fetch: mockTriageFetch({}) })
    );
    expect(res.claims).toHaveLength(0);
  });
});

// ---- The actual value test: does detonation evidence lift a THIN hash verdict? ----
// A hash whose only external evidence is a weak, sub-threshold VirusTotal reading
// (2 engines — below the ≥3-engine / ≥8% "meaningful" bar) gets no hash-critical
// floor and no consensus bonus today. It sits low with low completeness. Adding the
// missing first-party behavioral signal is exactly the gap this connector closes.
describe("value: sandbox_detonation lifts a thin hash verdict", () => {
  const indicator = makeIndicator({ type: "hash_sha256", value: MAL_HASH });

  const weakVt = makeEvidence({
    id: "ev_vt_weak",
    subjectId: indicator.id,
    sourceId: "src_vt",
    claimType: "reputation_assertion",
    claimValue: "VirusTotal: 2 malicious · 0 suspicious · 68 harmless (70 engines)",
    sourceConfidence: 0.5,
    signal: "supporting",
    observedAt: "2026-05-10T00:00:00.000Z",
    assertedAt: "2026-05-10T00:00:00.000Z",
  });

  const detonation = makeEvidence({
    id: "ev_triage",
    subjectId: indicator.id,
    sourceId: "src_triage",
    claimType: "sandbox_detonation",
    // Real stamped detonation: malicious with payload-drop + C2 + persistence
    // behaviors and a decoded C2 config — carries the [[det …]] tail the floor reads.
    claimValue: stampDetonationSummary({
      vendorLabel: "Hatching Triage",
      verdict: "malicious",
      behaviors: ["payload_drop", "c2", "persistence"],
      families: ["asyncrat"],
      c2IocCount: 1,
      score: 10,
      signatureCount: 6,
      techniques: ["T1059.001", "T1547.001"],
    }),
    sourceConfidence: 0.9,
    signal: "supporting",
    observedAt: "2026-05-10T00:00:00.000Z",
    assertedAt: "2026-05-10T00:00:00.000Z",
  });

  const vtSource = makeSource({
    id: "src_vt",
    name: "VirusTotal",
    category: "vendor",
    reliability: 0.7,
    independentDimension: "av_aggregator",
  });
  const sources = { src_vt: vtSource, src_triage: triageSource };

  it("materially raises the score versus the borrowed-VT-only baseline", () => {
    const before = computeVerdict(indicator, [weakVt], sources, NOW, { scoringScope: "external" });
    const after = computeVerdict(indicator, [weakVt, detonation], sources, NOW, {
      scoringScope: "external",
    });

    // The behavioral signal must materially raise the score, not merely nudge it.
    expect(after.score).toBeGreaterThan(before.score);
    // And it must clear the "low" cap the borrowed-VT-only baseline was stuck at:
    // the detonation floor lifts a thin hash into a real verdict band on first-party
    // behavioral proof (this is the whole point in Lookup/external scope).
    expect(after.score).toBeGreaterThanOrEqual(SCORE_FLOOR_HIGH);
    expect(after.assembly.maliciousEvidenceFloor).not.toBeNull();
    // Single independent dimension (the detonation — the thin VT is below the
    // meaningful-consensus bar) → HIGH. A second independent dimension would be
    // needed to reach critical.
    expect(after.assembly.maliciousFloorCorroborators).toBe(1);

    // External HASH completeness is now reputation + sandbox_detonation
    // (scoring-hash.ts HASH_EXTERNAL_EXPECTED_EVIDENCE), so adding the detonation
    // row RAISES completeness (the engine has now seen the sample detonated).
    // Assert it does not REGRESS, and surface the measured lift as a value read-out.
    const completenessBefore = computeCompleteness(indicator, [weakVt], "external");
    const completenessAfter = computeCompleteness(indicator, [weakVt, detonation], "external");
    expect(completenessAfter).toBeGreaterThanOrEqual(completenessBefore);

    // eslint-disable-next-line no-console
    console.log(
      `[value] score ${before.score}→${after.score} (${bucketFromScore(before.score)}→${bucketFromScore(after.score)}), ` +
        `completeness ${completenessBefore.toFixed(2)}→${completenessAfter.toFixed(2)}`
    );
  });

  it("a clean detonation (neutral) does NOT inflate a benign hash score", () => {
    const cleanDetonation = makeEvidence({
      ...detonation,
      id: "ev_triage_clean",
      claimValue: "Hatching Triage: sandbox detonation — no malicious behavior (score 1/10)",
      signal: "neutral",
      sourceConfidence: 0.4,
    });
    const cleanOnly = computeVerdict(indicator, [cleanDetonation], sources, NOW, {
      scoringScope: "external",
    });
    // Neutral evidence is descriptive: the score stays low (no supporting lift).
    expect(cleanOnly.score).toBeLessThan(400);
  });
});
