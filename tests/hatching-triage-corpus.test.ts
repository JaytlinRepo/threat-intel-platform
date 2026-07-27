import { describe, it, expect } from "vitest";
import { hatchingTriageAdapter } from "@/lib/connectors/hatching-triage";
import { computeVerdict, bucketFromScore } from "@/lib/scoring";
import { stampDetonationSummary } from "@/lib/scoring-detonation";
import type { AdapterContext, NormalizedClaim } from "@/lib/connectors/types";
import type { Evidence, IndicatorType, Source } from "@/lib/types";
import { makeEvidence, makeIndicator, makeSource, NOW } from "./fixtures";

// ------------------------------------------------------------------------
// Part A — adapter mapping across a corpus of detonation reports (IOC types,
// score bands, malformed payloads). Each case drives the real pull() with a
// mocked Triage search+overview and asserts the normalized claim.
// ------------------------------------------------------------------------

/** Mock fetch that records requested URLs so we can assert the search query field. */
function recordingFetch(overview: unknown, sampleId = "s-1"): { fetch: typeof fetch; urls: string[] } {
  const urls: string[] = [];
  const fetchFn = (async (url: string | URL | Request) => {
    const u = String(url);
    urls.push(u);
    if (u.includes("/api/v0/search")) {
      return new Response(JSON.stringify({ data: sampleId ? [{ id: sampleId }] : [] }), { status: 200 });
    }
    if (u.includes("/overview.json")) {
      return new Response(JSON.stringify(overview), { status: 200 });
    }
    return new Response("nf", { status: 404 });
  }) as unknown as typeof fetch;
  return { fetch: fetchFn, urls };
}

function ctx(type: IndicatorType, value: string, fetchImpl: typeof globalThis.fetch): AdapterContext {
  return { tenantId: "t", config: { apiKey: "k", lookupValue: value, lookupType: type }, fetch: fetchImpl };
}

interface MappingCase {
  name: string;
  type: IndicatorType;
  value: string;
  overview: Record<string, unknown>;
  expectSignal: NormalizedClaim["signal"];
  contains?: string[];
  techniques?: string[];
}

const HASH64 = "a".repeat(64);
const HASH64_B = "b".repeat(64);
const HASH64_C = "c".repeat(64);
const HASH32 = "d".repeat(32);

const MAPPING_CASES: MappingCase[] = [
  {
    name: "AsyncRAT — malicious score 10",
    type: "hash_sha256",
    value: HASH64,
    overview: {
      sample: { id: "s-1", created: "2026-05-10T00:00:00.000Z" },
      analysis: { score: 10, family: ["AsyncRAT"] },
      signatures: [{ name: "Drops PE", score: 8, ttp: ["T1059.001"] }, { name: "Run key", score: 7, ttp: ["T1547.001"] }],
    },
    expectSignal: "supporting",
    contains: ["malicious", "asyncrat"],
    techniques: ["T1059.001", "T1547.001"],
  },
  {
    name: "RedLine stealer — malicious score 9, multiple families dedup + lowercase",
    type: "hash_sha256",
    value: HASH64_B,
    overview: {
      sample: { id: "s-2", created: "2026-05-10T00:00:00.000Z" },
      analysis: { score: 9, family: ["RedLine", "redline", "Stealer"] },
      signatures: [{ name: "Credential access", score: 9, ttp: ["T1555"] }],
    },
    expectSignal: "supporting",
    contains: ["redline", "stealer"],
    techniques: ["T1555"],
  },
  {
    // Behavior-first: a C2 contact IS malicious behavior regardless of the vendor's
    // summary score — the report internals, not analysis.score, drive the verdict.
    name: "Loader — C2 contact behavior → malicious (even at summary score 6)",
    type: "hash_sha256",
    value: HASH64_C,
    overview: {
      sample: { id: "s-3", created: "2026-05-10T00:00:00.000Z" },
      analysis: { score: 6, family: [] },
      signatures: [{ name: "Contacts remote host", score: 6, ttp: ["T1071"] }],
    },
    expectSignal: "supporting",
    contains: ["malicious", "c2"],
    techniques: ["T1071"],
  },
  {
    // No high-severity behavior, only sandbox-evasion signatures → suspicious.
    name: "Anti-analysis only — suspicious (evasion, no threat-grade behavior)",
    type: "hash_sha256",
    value: HASH64,
    overview: {
      sample: { id: "s-3b", created: "2026-05-10T00:00:00.000Z" },
      analysis: { score: 5, family: [] },
      signatures: [{ name: "Checks for sandbox artifacts", score: 5, ttp: ["T1497"] }],
    },
    expectSignal: "supporting",
    contains: ["suspicious"],
    techniques: ["T1497"],
  },
  {
    name: "Score 5 with NO signatures at all → neutral (nothing observed)",
    type: "hash_sha256",
    value: HASH64,
    overview: {
      sample: { id: "s-4", created: "2026-05-10T00:00:00.000Z" },
      analysis: { score: 5, family: [] },
      signatures: [],
    },
    expectSignal: "neutral",
  },
  {
    name: "Clean Office doc — score 0 → neutral",
    type: "hash_sha256",
    value: HASH64_B,
    overview: {
      sample: { id: "s-5", created: "2026-05-10T00:00:00.000Z" },
      analysis: { score: 0, family: [] },
      signatures: [],
    },
    expectSignal: "neutral",
    contains: ["no malicious behavior"],
  },
  {
    name: "Emotet — MD5 hash, malicious score 8",
    type: "hash_md5",
    value: HASH32,
    overview: {
      sample: { id: "s-6", created: "2026-05-10T00:00:00.000Z" },
      analysis: { score: 8, family: ["Emotet"] },
      signatures: [{ name: "Process injection", score: 8, ttp: ["T1055", "bogus", "T99"] }],
    },
    expectSignal: "supporting",
    contains: ["emotet"],
    techniques: ["T1055"], // "bogus" + "T99" filtered out
  },
  {
    name: "Missing score field → neutral (no verdict)",
    type: "hash_sha256",
    value: HASH64_C,
    overview: {
      sample: { id: "s-7", created: "2026-05-10T00:00:00.000Z" },
      analysis: { family: ["Unknown"] },
      signatures: [{ name: "x", score: 3, ttp: [] }],
    },
    expectSignal: "neutral",
  },
];

describe("hatching-triage corpus — report mapping across score bands & IOC types", () => {
  for (const tc of MAPPING_CASES) {
    it(tc.name, async () => {
      const { fetch, urls } = recordingFetch(tc.overview, String(tc.overview.sample && (tc.overview.sample as { id: string }).id));
      const res = await hatchingTriageAdapter.pull(ctx(tc.type, tc.value, fetch));
      expect(res.claims).toHaveLength(1);
      const c = res.claims[0];
      expect(c.claimType).toBe("sandbox_detonation");
      expect(c.signal).toBe(tc.expectSignal);
      expect(c.indicatorType).toBe(tc.type);
      for (const s of tc.contains ?? []) expect(c.claimSummary.toLowerCase()).toContain(s);
      if (tc.techniques) expect(c.hints?.mitreTechniques).toEqual(tc.techniques);
      // Search must query the correct hash field for the IOC type.
      const searchUrl = urls.find((u) => u.includes("/search"))!;
      expect(searchUrl).toContain(tc.type === "hash_md5" ? "md5%3A" : "sha256%3A");
    });
  }

  it("survives a malformed overview payload without throwing", async () => {
    const badFetch = (async (url: string | URL | Request) => {
      const u = String(url);
      if (u.includes("/search")) return new Response(JSON.stringify({ data: [{ id: "s-x" }] }), { status: 200 });
      return new Response("<<not json>>", { status: 200 });
    }) as unknown as typeof fetch;
    const res = await hatchingTriageAdapter.pull(ctx("hash_sha256", HASH64, badFetch));
    expect(res.claims).toHaveLength(0);
  });

  it("watchlist path infers hash type by length and detonates each", async () => {
    const { fetch } = recordingFetch({
      sample: { id: "s-w", created: "2026-05-10T00:00:00.000Z" },
      analysis: { score: 10, family: ["AgentTesla"] },
      signatures: [{ name: "Keylogging", score: 9, ttp: ["T1056.001"] }],
    }, "s-w");
    const res = await hatchingTriageAdapter.pull({
      tenantId: "t",
      config: { apiKey: "k", watchlist: [HASH64, HASH32, "not-a-hash"] },
      fetch,
    });
    // Two valid hashes (sha256 + md5) map; "not-a-hash" is dropped.
    expect(res.claims).toHaveLength(2);
    expect(res.claims.every((c) => c.claimType === "sandbox_detonation")).toBe(true);
  });
});

// ------------------------------------------------------------------------
// Part B — scoring lift across an IOC corpus. Measures the score with and
// without the detonation claim for a diverse set of indicators, and asserts
// the directional invariants that make the connector safe:
//   supporting detonation raises (never lowers); neutral never lifts; a
//   detonation never collapses a benign known-good nor breaks an already-critical.
// ------------------------------------------------------------------------

const vtSource = makeSource({ id: "src_vt", name: "VirusTotal", category: "vendor", reliability: 0.7, independentDimension: "av_aggregator" });
const triageSource = makeSource({ id: "src_triage", name: "Hatching Triage", category: "vendor", reliability: 0.75, independentDimension: "dynamic_sandbox" });
const circlSource = makeSource({ id: "src_circl", name: "CIRCL hashlookup", category: "open_source", reliability: 0.9, independentDimension: "known_good_hashset" });
const SOURCES: Record<string, Source> = { src_vt: vtSource, src_triage: triageSource, src_circl: circlSource };

function detonationEv(subjectId: string, signal: Evidence["signal"], conf: number, summary: string): Evidence {
  return makeEvidence({
    id: `ev_triage_${subjectId}`,
    subjectId,
    sourceId: "src_triage",
    claimType: "sandbox_detonation",
    claimValue: summary,
    sourceConfidence: conf,
    signal,
    observedAt: "2026-05-10T00:00:00.000Z",
    assertedAt: "2026-05-10T00:00:00.000Z",
  });
}

interface ScoringCase {
  name: string;
  type: IndicatorType;
  baseline: (id: string) => Evidence[];
  detonation: (id: string) => Evidence;
  expect: "raises" | "flat" | "stays-critical" | "no-collapse";
  /** When set, assert the post-detonation bucket — proves the floor's band. */
  expectBucketAfter?: "medium" | "high" | "critical";
}

// Real stamped detonation summaries (carry the [[det …]] tail the floor reads).
const MAL_DETONATION = stampDetonationSummary({
  vendorLabel: "Hatching Triage",
  verdict: "malicious",
  behaviors: ["payload_drop", "c2", "persistence"],
  families: ["asyncrat"],
  c2IocCount: 1,
  score: 10,
  signatureCount: 6,
  techniques: ["T1059.001", "T1547.001"],
});
const SUS_DETONATION = stampDetonationSummary({
  vendorLabel: "Hatching Triage",
  verdict: "suspicious",
  behaviors: [],
  families: [],
  c2IocCount: 0,
  score: 6,
  signatureCount: 1,
  techniques: ["T1497"],
});
const CLEAN_DETONATION = stampDetonationSummary({
  vendorLabel: "Hatching Triage",
  verdict: "clean",
  behaviors: [],
  families: [],
  c2IocCount: 0,
  score: 1,
});

const vtEv = (id: string, txt: string, conf: number): Evidence =>
  makeEvidence({ id: `ev_vt_${id}`, subjectId: id, sourceId: "src_vt", claimType: "reputation_assertion", claimValue: txt, sourceConfidence: conf, signal: "supporting", observedAt: "2026-05-10T00:00:00.000Z", assertedAt: "2026-05-10T00:00:00.000Z" });

const SCORING_CASES: ScoringCase[] = [
  {
    name: "thin VT (2/70) + malicious detonation",
    type: "hash_sha256",
    baseline: (id) => [vtEv(id, "VirusTotal: 2 malicious · 0 suspicious · 68 harmless (70 engines)", 0.5)],
    detonation: (id) => detonationEv(id, "supporting", 0.9, MAL_DETONATION),
    expect: "raises",
  },
  {
    // The Lookup goal: with NO VT consensus, a behaviorally-confirmed malicious
    // detonation still reaches HIGH on first-party behavioral proof alone. Under
    // the parity floor this is ONE independent malicious dimension → high;
    // critical requires a SECOND independent dimension (a meaningful VT consensus
    // alongside it — see "strong VT already critical + detonation").
    name: "no VT at all + malicious detonation (detonation is the only signal)",
    type: "hash_sha256",
    baseline: () => [],
    detonation: (id) => detonationEv(id, "supporting", 0.9, MAL_DETONATION),
    expect: "raises",
    expectBucketAfter: "high",
  },
  {
    name: "MD5 hash, thin VT + malicious detonation",
    type: "hash_md5",
    baseline: (id) => [vtEv(id, "VirusTotal: 1 malicious · 0 suspicious · 69 harmless (70 engines)", 0.5)],
    detonation: (id) => detonationEv(id, "supporting", 0.9, MAL_DETONATION),
    expect: "raises",
  },
  {
    name: "suspicious detonation lifts to medium, not critical",
    type: "hash_sha256",
    baseline: () => [],
    detonation: (id) => detonationEv(id, "supporting", 0.6, SUS_DETONATION),
    expect: "raises",
    expectBucketAfter: "medium",
  },
  {
    name: "clean (neutral) detonation does not lift",
    type: "hash_sha256",
    baseline: () => [],
    detonation: (id) => detonationEv(id, "neutral", 0.4, CLEAN_DETONATION),
    expect: "flat",
  },
  {
    name: "strong VT already critical + detonation stays critical",
    type: "hash_sha256",
    baseline: (id) => [vtEv(id, "VirusTotal: 45 malicious · 0 suspicious · 18 harmless (63 engines)", 0.95)],
    detonation: (id) => detonationEv(id, "supporting", 0.9, MAL_DETONATION),
    expect: "stays-critical",
  },
  {
    name: "CIRCL known-good + malicious detonation does not collapse to benign",
    type: "hash_sha256",
    baseline: (id) => [
      vtEv(id, "VirusTotal: 20 malicious · 0 suspicious · 50 harmless (70 engines)", 0.95),
      makeEvidence({ id: `ev_circl_${id}`, subjectId: id, sourceId: "src_circl", claimType: "reputation_assertion", claimValue: "CIRCL hashlookup: known-good software reference (NSRL) · trust 90", sourceConfidence: 0.9, signal: "contradicting", chainOfCustody: [{ at: "2026-05-01T00:00:00.000Z", by: "src_circl", action: "enriched" }] }),
    ],
    detonation: (id) => detonationEv(id, "supporting", 0.9, MAL_DETONATION),
    expect: "no-collapse",
  },
];

describe("hatching-triage corpus — scoring lift across IOCs", () => {
  const rows: string[] = [];

  for (const tc of SCORING_CASES) {
    it(tc.name, () => {
      const ind = makeIndicator({ type: tc.type, value: tc.type === "hash_md5" ? HASH32 : HASH64 });
      const base = tc.baseline(ind.id);
      const withDet = [...base, tc.detonation(ind.id)];
      const before = computeVerdict(ind, base, SOURCES, NOW, { scoringScope: "external" });
      const after = computeVerdict(ind, withDet, SOURCES, NOW, { scoringScope: "external" });
      rows.push(
        `${tc.name.padEnd(52)} ${Math.round(before.score).toString().padStart(4)}→${Math.round(after.score).toString().padStart(4)}  ${bucketFromScore(before.score)}→${bucketFromScore(after.score)}`
      );

      if (tc.expectBucketAfter) {
        expect(bucketFromScore(after.score)).toBe(tc.expectBucketAfter);
      }

      if (tc.expect === "raises") {
        expect(after.score).toBeGreaterThan(before.score);
      } else if (tc.expect === "flat") {
        expect(after.score).toBeCloseTo(before.score, 0);
      } else if (tc.expect === "stays-critical") {
        expect(after.score).toBeGreaterThanOrEqual(before.score);
        expect(bucketFromScore(after.score)).toBe("critical");
      } else if (tc.expect === "no-collapse") {
        // Detonation must never trigger a benign ceiling nor drop the score below baseline.
        expect(after.assembly.benignConsensusCeiling).toBeNull();
        expect(after.score).toBeGreaterThanOrEqual(before.score);
      }
    });
  }

  it("prints the corpus lift table", () => {
    // eslint-disable-next-line no-console
    console.log("\n[corpus]\n" + rows.join("\n") + "\n");
    expect(rows.length).toBeGreaterThan(0);
  });
});
