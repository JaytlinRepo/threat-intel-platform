import { describe, expect, it } from "vitest";
import {
  formatThreatActorBriefSection,
  resolveThreatActorBrief,
} from "@/lib/agent/threat-actor-briefs";
import { formatLookupStandaloneAnalystReply } from "@/lib/agent/lookup-analyst-research";

describe("resolveThreatActorBrief", () => {
  it("resolves Scattered Spider and aliases", () => {
    const brief = resolveThreatActorBrief("Scattered Spider");
    expect(brief?.canonicalName).toBe("Scattered Spider");
    expect(resolveThreatActorBrief("UNC3944")?.canonicalName).toBe("Scattered Spider");
  });

  it("resolves APT29 aliases", () => {
    expect(resolveThreatActorBrief("Cozy Bear")?.canonicalName).toBe("APT29");
  });
});

describe("formatThreatActorBriefSection", () => {
  it("includes substantive bullets for known actors", () => {
    const brief = resolveThreatActorBrief("Scattered Spider")!;
    const section = formatThreatActorBriefSection(brief);
    expect(section).toContain("identity-centric");
    expect(section).toContain("ransomware");
    expect(section).toContain("•");
  });
});

describe("formatLookupStandaloneAnalystReply threat actors", () => {
  it("includes public reporting context for Scattered Spider", () => {
    const reply = formatLookupStandaloneAnalystReply("TELL ME ABOUT SCATTERED SPIDER");
    expect(reply).toContain("Scattered Spider");
    expect(reply).toContain("identity-centric");
    expect(reply).toContain("financially motivated");
    expect(reply).not.toMatch(/^Here's what I can pull together[\s\S]*From the open web$/);
  });
});
