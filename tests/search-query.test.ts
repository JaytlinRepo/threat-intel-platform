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

describe("interpret() — structured field:value syntax", () => {
  it("parses mixed field:value and shorthand tokens separated by commas", () => {
    const r = interpret("type:ip, domain");
    expect(r.query.types).toEqual(["ip", "domain"]);
    expect(r.confidence).toBe("high");
  });

  it("parses multiple shorthand types after a structured clause", () => {
    const r = interpret("type:ip, domain, url");
    expect(r.query.types).toEqual(["ip", "domain", "url"]);
  });

  it("parses field:value clauses joined with AND", () => {
    const r = interpret("type:ip AND activity:c2 AND internal:true");
    expect(r.query.types).toEqual(["ip"]);
    expect(r.query.activities).toEqual(["c2"]);
    expect(r.query.internalOnly).toBe(true);
    expect(r.confidence).toBe("high");
  });

  it("round-trips renderQuery output through interpret", () => {
    const q = {
      ...EMPTY_QUERY,
      types: ["domain" as const],
      activities: ["phishing_infrastructure" as const],
      observedWithinDays: 7,
    };
    const rendered = renderQuery(q);
    const r = interpret(rendered);
    expect(r.query.types).toEqual(q.types);
    expect(r.query.activities).toEqual(q.activities);
    expect(r.query.observedWithinDays).toBe(7);
  });
});

describe("interpret() — natural language to structured query", () => {
  it("binds 'last 24 hours' to observed:[now-1d TO now]", () => {
    const r = interpret("indicators from the last 24 hours");
    expect(r.query.observedWithinDays).toBe(1);
    expect(r.bindings.some((b) => b.boundTo.includes("now-1d"))).toBe(true);
  });

  it("binds 'last week' to observed:[now-7d TO now]", () => {
    const r = interpret("APT29 indicators last week");
    expect(r.query.observedWithinDays).toBe(7);
    expect(r.query.threatGroupIds).toContain("tg_apt29");
  });

  it("binds 'high confidence' to score:>=500", () => {
    const r = interpret("high confidence IPs");
    expect(r.query.scoreMin).toBe(500);
  });

  it("binds 'medium severity' to score:>=200", () => {
    const r = interpret("medium severity domains");
    expect(r.query.scoreMin).toBe(200);
  });

  it("binds 'critical confidence' to score:>=800", () => {
    const r = interpret("critical confidence hashes");
    expect(r.query.scoreMin).toBe(800);
  });

  it("does not bind a score floor when 'medium'/'critical' appear only as a bare word", () => {
    // A domain that contains 'medium' must not silently apply score:>=200,
    // and 'critical infrastructure' phrasing must not apply score:>=800 —
    // the severity binder requires a qualifier (confidence/risk/score/severity).
    expect(interpret("medium.com").query.scoreMin).toBeUndefined();
    expect(interpret("critical infrastructure sector domains").query.scoreMin).toBeUndefined();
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

  it("treats short numeric prefixes as a live value filter", () => {
    const r = interpret("18");
    expect(r.query.text).toBe("18");
    expect(r.confidence).toBe("high");
  });

  it("treats partial IP input as a substring filter while typing", () => {
    const r = interpret("185");
    expect(r.query.text).toBe("185");
  });

  it("promotes unbound tokens to a text substring search", () => {
    const r = interpret("xyzzy frobnitz quux");
    expect(r.query.text).toBe("xyzzy frobnitz quux");
    expect(r.confidence).toBe("high");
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

  it("does not fold NL filler into text when structural filters bind", () => {
    const r = interpret("c2 we saw in our network last week");
    expect(r.query.activities).toContain("c2");
    expect(r.query.internalOnly).toBe(true);
    expect(r.query.observedWithinDays).toBe(7);
    expect(r.query.text).toBeUndefined();
  });

  it("resolves actor names to threat group filters alongside time windows", () => {
    const r = interpret("APT29 indicators last week");
    expect(r.query.observedWithinDays).toBe(7);
    expect(r.query.threatGroupIds).toContain("tg_apt29");
    expect(r.query.text).toBeUndefined();
  });

  it("binds 'scores higher than 900' to score:>=900", () => {
    const r = interpret("indicators with scores higher than 900");
    expect(r.query.scoreMin).toBe(900);
    expect(r.query.text).toBeUndefined();
  });

  it("does not treat conversational filler as text for C2 queries", () => {
    const r = interpret("I want all C2 indicators");
    expect(r.query.activities).toContain("c2");
    expect(r.query.text).toBeUndefined();
  });

  it("treats c2 related as activity filter only", () => {
    const r = interpret("I want to see all c2 related indicators");
    expect(r.query.activities).toEqual(["c2"]);
    expect(r.query.text).toBeUndefined();
    expect(renderQuery(r.query)).toBe("activity:c2");
  });

  it("binds provisional state from natural language", () => {
    const r = interpret("provisional C2 IPs");
    expect(r.query.states).toContain("provisional");
    expect(r.query.activities).toContain("c2");
    expect(r.query.types).toContain("ip");
  });

  it("binds scores lower than N to scoreMax", () => {
    const r = interpret("domains with scores lower than 400");
    expect(r.query.scoreMax).toBe(400);
    expect(r.query.types).toContain("domain");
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

  it("filters by scoreMin using computed verdict scores", () => {
    // Internal observation plus supporting evidence builds the score above the floor.
    const strongEvidence = [
      makeEvidence({
        id: "ev_strong",
        subjectId: "ind_internal_c2",
        claimType: "reputation_assertion",
        signal: "supporting",
        sourceConfidence: 0.95,
        observedAt: new Date().toISOString(),
        assertedAt: new Date().toISOString(),
      }),
    ];
    const out = executeQuery(
      { ...EMPTY_QUERY, scoreMin: 520 },
      indicators,
      strongEvidence,
      sources
    );
    expect(out.map((i) => i.id)).toEqual(["ind_internal_c2"]);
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

  it("treats bare free-text input as a value substring search", () => {
    const r = interpret("evil");
    expect(r.query.text).toBe("evil");
    expect(r.confidence).not.toBe("low");
  });

  it("returns all indicators on an empty (no-filter) query", () => {
    const out = executeQuery(EMPTY_QUERY, indicators, evidence, sources);
    expect(out).toHaveLength(indicators.length);
  });

  it("returns internal C2 indicators for conversational NL query", () => {
    const r = interpret("c2 we saw in our network last week");
    const recentInternalC2 = indicators.map((i) =>
      i.id === "ind_internal_c2"
        ? { ...i, createdAt: new Date().toISOString() }
        : i
    );
    const out = executeQuery(r.query, recentInternalC2, evidence, sources);
    expect(out).toHaveLength(1);
    expect(out[0].id).toBe("ind_internal_c2");
  });
});
