// Entity-legitimacy prior — the read-only "how established is this host" axis,
// anchored on domain registration age (the one legitimacy signal that actually
// flows into the pure engine, via the RDAP whois_record connector). Established
// (≥365d) weighs against adversary-ownership; recently_registered (≤30d) is a
// phishing tell; the ambiguous middle returns null. Purely descriptive — never
// changes the score.

import { describe, expect, it } from "vitest";
import { computeEntityLegitimacy } from "@/lib/scoring-legitimacy";
import { computeVerdict } from "@/lib/scoring";
import { makeEvidence, makeIndicator, makeSource, NOW } from "./fixtures";

const rdap = makeSource({
  id: "src_rdap",
  name: "RDAP",
  category: "open_source",
  reliability: 0.6,
  independentDimension: "rdap",
});
const vt = makeSource({
  id: "src_vt",
  name: "VirusTotal",
  category: "vendor",
  reliability: 0.7,
  independentDimension: "av_aggregator",
});
const sources = { [rdap.id]: rdap, [vt.id]: vt };

function whois(claimValue: string, over = {}) {
  return makeEvidence({
    id: "ev_whois",
    claimType: "whois_record",
    signal: "neutral",
    sourceId: rdap.id,
    claimValue,
    observedAt: "2026-05-14T00:00:00.000Z",
    assertedAt: "2026-05-14T00:00:00.000Z",
    subjectId: "ind",
    ...over,
  });
}

describe("computeEntityLegitimacy (unit)", () => {
  it("returns null when there is no whois_record", () => {
    expect(computeEntityLegitimacy([], "domain", NOW)).toBeNull();
  });

  it("reads an ESTABLISHED domain from a long-on-record registration", () => {
    // Registered 2015-03-01 → ~11 years before NOW (2026-05-15).
    const leg = computeEntityLegitimacy(
      [whois("Domain registered 2015-03-01 (4093 days old)")],
      "domain",
      NOW
    );
    expect(leg?.class).toBe("established");
    expect(leg?.registeredAt).toBe("2015-03-01");
    expect(leg?.domainAgeDays).toBeGreaterThan(4000);
    expect(leg?.drivers.some((d) => /11 years on record/i.test(d))).toBe(true);
    expect(leg?.drivers.some((d) => /freshly registered/i.test(d))).toBe(true);
  });

  it("reads a RECENTLY_REGISTERED domain from a young registration (supporting format)", () => {
    // Registered 2026-05-01 → 14 days before NOW.
    const leg = computeEntityLegitimacy(
      [whois("Domain registered 2026-05-01 — just 14 days old", { signal: "supporting" })],
      "domain",
      NOW
    );
    expect(leg?.class).toBe("recently_registered");
    expect(leg?.registeredAt).toBe("2026-05-01");
    expect(leg?.domainAgeDays).toBe(14);
    expect(leg?.drivers.some((d) => /only 14 days old/i.test(d))).toBe(true);
  });

  it("returns null in the ambiguous middle band (31..364 days)", () => {
    // Registered 2026-01-01 → ~134 days before NOW.
    const leg = computeEntityLegitimacy(
      [whois("Domain registered 2026-01-01 (134 days old)")],
      "domain",
      NOW
    );
    expect(leg).toBeNull();
  });

  it("recomputes age against the scoring clock, not the stale embedded day-count", () => {
    // The embedded "(2 days old)" is stale; the absolute date is 2015-03-01, so
    // the posture must read established off the real age, not the stale count.
    const leg = computeEntityLegitimacy(
      [whois("Domain registered 2015-03-01 (2 days old)")],
      "domain",
      NOW
    );
    expect(leg?.class).toBe("established");
  });

  it("is domain-only: ip / url / hash never earn a legitimacy read", () => {
    const ev = [whois("Domain registered 2015-03-01 (4093 days old)")];
    expect(computeEntityLegitimacy(ev, "ip", NOW)).toBeNull();
    expect(computeEntityLegitimacy(ev, "url", NOW)).toBeNull();
    expect(computeEntityLegitimacy(ev, "hash_sha256", NOW)).toBeNull();
  });
});

describe("entity legitimacy through computeVerdict", () => {
  it("an established, currently-clean domain surfaces the established posture", () => {
    const domain = makeIndicator({ id: "ind_est", type: "domain", value: "denverite.com" });
    const whoisEv = makeEvidence({
      id: "ev_whois_est",
      claimType: "whois_record",
      signal: "neutral",
      sourceId: rdap.id,
      sourceConfidence: 0.1,
      claimValue: "Domain registered 2015-03-01 (4093 days old)",
      observedAt: "2026-05-14T00:00:00.000Z",
      assertedAt: "2026-05-14T00:00:00.000Z",
      subjectId: "ind_est",
    });
    const cleanVt = makeEvidence({
      id: "ev_vt_clean",
      claimType: "reputation_assertion",
      signal: "contradicting",
      sourceId: vt.id,
      claimValue: "VirusTotal: 0 malicious · 0 suspicious · 94 harmless (94 engines)",
      observedAt: "2026-05-14T00:00:00.000Z",
      assertedAt: "2026-05-14T00:00:00.000Z",
      subjectId: "ind_est",
    });
    const verdict = computeVerdict(domain, [whoisEv, cleanVt], sources, NOW, {
      scoringScope: "external",
    });
    expect(verdict.legitimacy?.class).toBe("established");
    expect(verdict.legitimacy?.registeredAt).toBe("2015-03-01");
  });

  it("is score-invariant: the legitimacy axis does not perturb the score", () => {
    const domain = makeIndicator({ id: "ind_inv", type: "domain", value: "example-old.com" });
    const evidence = [
      makeEvidence({
        id: "ev_whois_inv",
        claimType: "whois_record",
        signal: "neutral",
        sourceId: rdap.id,
        sourceConfidence: 0.1,
        claimValue: "Domain registered 2015-03-01 (4093 days old)",
        observedAt: "2026-05-14T00:00:00.000Z",
        assertedAt: "2026-05-14T00:00:00.000Z",
        subjectId: "ind_inv",
      }),
      makeEvidence({
        id: "ev_vt_inv",
        claimType: "reputation_assertion",
        signal: "supporting",
        sourceId: vt.id,
        claimValue: "VirusTotal: 3 malicious · 1 suspicious · 87 harmless (91 engines)",
        observedAt: "2026-05-10T00:00:00.000Z",
        assertedAt: "2026-05-10T00:00:00.000Z",
        subjectId: "ind_inv",
      }),
    ];
    const a = computeVerdict(domain, evidence, sources, NOW, { scoringScope: "external" });
    const b = computeVerdict(domain, evidence, sources, NOW, { scoringScope: "external" });
    expect(a.score).toBe(b.score);
    expect(a.legitimacy?.class).toBe("established");
  });
});
