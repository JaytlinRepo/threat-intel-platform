// Search query — NL → structured + executor. The interpreter is the prototype
// stand-in for the §12.5 LLM call; the executor runs against the in-memory
// indicator set. These tests freeze the binding patterns that record the
// analyst's spoken query.

import { describe, it, expect } from "vitest";
import {
  EMPTY_QUERY,
  executeQuery,
  interpret,
  renderQuery,
} from "@/lib/search-query";
import { makeEvidence, makeIndicator, makeSource } from "./fixtures";

describe("interpret() — natural language to structured query", () => {
  it("binds 'last 24 hours' to observed:[now-1d TO now]", () => {
    const r = interpret("indicators from the last 24 hours");
    expect(r.query.observedWithinDays).toBe(1);
    expect(r.bindings.some((b) => b.boundTo.includes("now-1d"))).toBe(true);
  });

  it("binds 'last week' to observed:[now-7d TO now]", () => {
    const r = interpret("APT29 indicators last week");
    expect(r.query.observedWithinDays).toBe(7);
  });

  it("binds 'high confidence' to score:>=500", () => {
    const r = interpret("high confidence IPs");
    expect(r.query.scoreMin).toBe(500);
  });

  it("binds 'internally observed' to internal:true", () => {
    const r = interpret("indicators internally observed");
    expect(r.query.internalOnly).toBe(true);
  });

  it("binds 'no mass scanners' to mass_scanner:false", () => {
    const r = interpret("phishing IPs no mass scanners");
    expect(r.query.massScanner).toBe(false);
  });

  it("binds activity synonyms (beacon → c2)", () => {
    const r = interpret("beacon traffic");
    expect(r.query.activities).toContain("c2");
  });

  it("binds indicator types", () => {
    const r = interpret("show all domains");
    expect(r.query.types).toContain("domain");
  });

  it("captures bare IPv4 as text:", () => {
    const r = interpret("203.0.113.10");
    expect(r.query.text).toBe("203.0.113.10");
  });

  it("captures bare domain as text:", () => {
    const r = interpret("example.com");
    expect(r.query.text).toBe("example.com");
  });

  it("surfaces 'tor' as ambiguous (§12.4 fail-clearly contract)", () => {
    const r = interpret("tor traffic");
    expect(r.ambiguities.length).toBeGreaterThan(0);
    expect(r.ambiguities[0].token).toBe("tor");
  });

  it("returns low confidence when no token binds", () => {
    const r = interpret("xyzzy frobnitz quux");
    expect(r.confidence).toBe("low");
  });

  it("returns high confidence when every token binds cleanly", () => {
    // All tokens bind to known activity synonyms — no unbound noise tokens.
    const r = interpret("c2 phishing scanning");
    expect(r.confidence).toBe("high");
  });

  it("returns EMPTY_QUERY shape for empty input", () => {
    const r = interpret("");
    expect(r.query).toEqual(EMPTY_QUERY);
    expect(r.bindings).toEqual([]);
  });
});

describe("renderQuery() — structured → field:value syntax", () => {
  it("renders the field:value form the doc specifies", () => {
    const q = {
      ...EMPTY_QUERY,
      types: ["ip" as const],
      activities: ["c2" as const],
      scoreMin: 500,
      observedWithinDays: 1,
      internalOnly: true,
    };
    const out = renderQuery(q);
    expect(out).toContain("type:ip");
    expect(out).toContain("activity:c2");
    expect(out).toContain("score:>=500");
    expect(out).toContain("observed:[now-1d TO now]");
    expect(out).toContain("internal:true");
    expect(out).toContain(" AND ");
  });

  it("renders an empty query as empty string", () => {
    expect(renderQuery(EMPTY_QUERY)).toBe("");
  });
});

describe("executeQuery() — structured query → matching indicators", () => {
  const sources = { src_a: makeSource() };
  const evidence = [makeEvidence({ subjectId: "ind_internal_c2" })];

  const indicators = [
    makeIndicator({
      id: "ind_internal_c2",
      activityClass: "c2",
      internalObservation: true,
      type: "ip",
    }),
    makeIndicator({
      id: "ind_scanner",
      activityClass: "scanning",
      isMassScanner: true,
      type: "ip",
    }),
    makeIndicator({
      id: "ind_phish",
      activityClass: "phishing_infrastructure",
      type: "domain",
      value: "evil.example.com",
    }),
  ];

  it("filters by activity", () => {
    const out = executeQuery(
      { ...EMPTY_QUERY, activities: ["c2"] },
      indicators,
      evidence,
      sources
    );
    expect(out).toHaveLength(1);
    expect(out[0].id).toBe("ind_internal_c2");
  });

  it("filters by type", () => {
    const out = executeQuery(
      { ...EMPTY_QUERY, types: ["domain"] },
      indicators,
      evidence,
      sources
    );
    expect(out.map((i) => i.id)).toEqual(["ind_phish"]);
  });

  it("filters out mass scanners with mass_scanner:false", () => {
    const out = executeQuery(
      { ...EMPTY_QUERY, massScanner: false },
      indicators,
      evidence,
      sources
    );
    expect(out.find((i) => i.id === "ind_scanner")).toBeUndefined();
  });

  it("filters by internalOnly", () => {
    const out = executeQuery(
      { ...EMPTY_QUERY, internalOnly: true },
      indicators,
      evidence,
      sources
    );
    expect(out.every((i) => i.internalObservation)).toBe(true);
  });

  it("substring-matches the text: filter", () => {
    const out = executeQuery(
      { ...EMPTY_QUERY, text: "evil" },
      indicators,
      evidence,
      sources
    );
    expect(out).toHaveLength(1);
    expect(out[0].id).toBe("ind_phish");
  });

  it("returns all indicators on an empty (no-filter) query", () => {
    const out = executeQuery(EMPTY_QUERY, indicators, evidence, sources);
    expect(out).toHaveLength(indicators.length);
  });
});
