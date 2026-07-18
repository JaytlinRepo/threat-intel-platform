import { describe, expect, it } from "vitest";
import {
  describeLookupDelta,
  diffSnapshots,
  snapshotFromVerdict,
  type LookupSnapshot,
} from "@/lib/ide/lookup-delta";

const base: LookupSnapshot = {
  score: 100,
  severity: "low",
  sources: ["AbuseIPDB", "VirusTotal"],
  claimCount: 4,
  at: "2026-07-15T00:00:00.000Z",
};

describe("snapshotFromVerdict", () => {
  it("sorts sources for stable diffs and stamps a time", () => {
    const snap = snapshotFromVerdict({
      score: 200,
      severity: "medium",
      sources: ["VirusTotal", "AbuseIPDB"],
      claimCount: 3,
      at: "2026-07-16T00:00:00.000Z",
    });
    expect(snap.sources).toEqual(["AbuseIPDB", "VirusTotal"]);
    expect(snap.at).toBe("2026-07-16T00:00:00.000Z");
  });
});

describe("diffSnapshots", () => {
  it("returns null when nothing material changed", () => {
    expect(diffSnapshots(base, { ...base, at: "2026-07-16T00:00:00.000Z", claimCount: 9 })).toBeNull();
  });

  it("detects a score increase and severity escalation", () => {
    const next: LookupSnapshot = { ...base, score: 219, severity: "medium" };
    const delta = diffSnapshots(base, next);
    expect(delta).not.toBeNull();
    expect(delta!.scoreDelta).toBe(119);
    expect(delta!.severityChange).toEqual({ from: "low", to: "medium" });
  });

  it("detects added and removed sources", () => {
    const next: LookupSnapshot = { ...base, sources: ["AbuseIPDB", "ThreatFox"] };
    const delta = diffSnapshots(base, next);
    expect(delta!.addedSources).toEqual(["ThreatFox"]);
    expect(delta!.removedSources).toEqual(["VirusTotal"]);
  });
});

describe("describeLookupDelta", () => {
  it("leads with severity, then score, then source changes", () => {
    const delta = diffSnapshots(base, {
      ...base,
      score: 219,
      severity: "medium",
      sources: ["AbuseIPDB", "VirusTotal", "ThreatFox"],
    })!;
    const phrases = describeLookupDelta(delta);
    expect(phrases[0]).toBe("Severity Low → Medium");
    expect(phrases[1]).toBe("Score +119");
    expect(phrases[2]).toContain("+1 source (ThreatFox)");
  });

  it("shows a negative score delta without a plus sign", () => {
    const delta = diffSnapshots(base, { ...base, score: 40 })!;
    expect(describeLookupDelta(delta)).toEqual(["Score -60"]);
  });
});
