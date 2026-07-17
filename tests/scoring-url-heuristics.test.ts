import { describe, expect, it } from "vitest";
import { isMalwareDropperUrl } from "@/lib/scoring-url-heuristics";
import { computeVerdictAsOf } from "@/lib/scoring";
import { makeEvidence, makeIndicator, makeSource, NOW } from "./fixtures";

describe("isMalwareDropperUrl", () => {
  it("flags raw-IP-host arch-binary / dropper URLs", () => {
    for (const u of [
      "http://45.135.194.50/arm7",
      "http://45.135.194.50/x86",
      "http://45.135.194.50/mpsl",
      "http://45.135.194.50/sparc",
      "http://42.239.177.59:46786/bin.sh",
      "http://39.87.0.220:57104/i",
      "http://41.216.189.236/nz.sh",
      "http://41.216.189.236/nz.x86",
    ]) {
      expect(isMalwareDropperUrl(u), u).toBe(true);
    }
  });

  it("does NOT flag benign or domain-hosted URLs", () => {
    for (const u of [
      "https://github.com/user/repo",
      "http://example.com/index.html",
      "https://cdn.example.com/app.js",
      "http://8.8.8.8/",
      "https://1.2.3.4/dashboard/home",
      "http://raw.githubusercontent.com/a/b/x86", // arch word but domain host
    ]) {
      expect(isMalwareDropperUrl(u), u).toBe(false);
    }
  });
});

describe("malware-dropper URL score floor", () => {
  it("lands a dropper URL in high even with only a single VT-supporting claim", () => {
    const ind = makeIndicator({ id: "u1", type: "url", value: "http://45.135.194.50/arm7" });
    const ev = [
      makeEvidence({
        id: "e",
        subjectId: "u1",
        sourceId: "src_vt",
        claimType: "reputation_assertion",
        signal: "supporting",
        sourceConfidence: 0.4,
        observedAt: "2026-05-14T00:00:00.000Z",
        assertedAt: "2026-05-14T00:00:00.000Z",
      }),
    ];
    const sources = { src_vt: makeSource({ id: "src_vt", category: "vendor", reliability: 0.7 }) };
    const v = computeVerdictAsOf(ind, ev, sources, NOW, { scoringScope: "external" });
    expect(v.score).toBeGreaterThanOrEqual(500); // high
    expect(v.assembly.dropperUrlFloor).not.toBeNull();
  });

  it("does not floor a benign URL", () => {
    const ind = makeIndicator({ id: "u2", type: "url", value: "https://github.com/x/y" });
    const v = computeVerdictAsOf(ind, [], {}, NOW, { scoringScope: "external" });
    expect(v.assembly.dropperUrlFloor).toBeNull();
  });
});
