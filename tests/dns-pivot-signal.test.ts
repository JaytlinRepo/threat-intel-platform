import { describe, expect, it } from "vitest";
import {
  annotatePassiveDnsClaimSummary,
  hasHighEntropyDnsLabel,
  isDynamicDnsHostname,
  isInterestingDnsPivot,
} from "@/lib/dns-pivot-signal";
import { describeEvidenceContribution } from "@/lib/verdict-display";
import { makeEvidence, makeSource } from "./fixtures";

describe("dns-pivot-signal", () => {
  it("recognizes dynamic-DNS provider hostnames", () => {
    expect(isDynamicDnsHostname("nsrsetfde.ddnsgeek.com")).toBe(true);
    expect(isDynamicDnsHostname("foo.duckdns.org")).toBe(true);
    expect(isDynamicDnsHostname("example.com")).toBe(false);
  });

  it("flags high-entropy leftmost labels", () => {
    expect(hasHighEntropyDnsLabel("nsrsetfde.ddnsgeek.com")).toBe(true);
    expect(hasHighEntropyDnsLabel("mail.google.com")).toBe(false);
  });

  it("annotates VT resolution summaries without breaking the host↔ip parse shape", () => {
    const annotated = annotatePassiveDnsClaimSummary(
      "VirusTotal resolution: nsrsetfde.ddnsgeek.com ↔ 185.220.101.42"
    );
    expect(annotated).toContain("(dynamic DNS — pivot)");
    expect(annotated).toMatch(/↔\s*185\.220\.101\.42/);
    expect(annotatePassiveDnsClaimSummary(annotated)).toBe(annotated);
  });
});

describe("describeEvidenceContribution — DNS pivots", () => {
  it("labels interesting passive DNS as a score-neutral pivot, not ignorable context", () => {
    const source = makeSource({ id: "src_vt", name: "VirusTotal" });
    const evidence = makeEvidence({
      id: "ev_pdns",
      sourceId: source.id,
      claimType: "passive_dns",
      claimValue: "VirusTotal resolution: nsrsetfde.ddnsgeek.com ↔ 185.220.101.42",
      sourceConfidence: 0.65,
      signal: "neutral",
    });
    expect(describeEvidenceContribution(evidence, source, 0)).toMatch(/score-neutral pivot/i);
    expect(isInterestingDnsPivot(evidence.claimValue)).toBe(true);
  });
});
