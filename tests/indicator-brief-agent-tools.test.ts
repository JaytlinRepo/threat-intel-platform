import { describe, expect, it } from "vitest";
import {
  gatherDocumentToolEntries,
  gatherMitreToolFacts,
  runBriefAgentTools,
} from "@/lib/indicator-brief-agent-tools";
import type { Evidence, Indicator, Source, ThreatGroup } from "@/lib/types";

const apt29: ThreatGroup = {
  id: "tg_apt29",
  canonicalName: "APT29",
  aliases: ["Cozy Bear"],
  motivation: "Espionage",
  origin: "Russia",
  active: true,
  attackTechniques: ["T1566.002", "T1071.001"],
};

const indicator: Indicator = {
  id: "ind_1",
  type: "hash_sha256",
  value: "abc123",
  state: "published",
  createdAt: "2024-06-01T00:00:00Z",
  submittedBy: "user_1",
  sensitivity: "TLP:GREEN",
  activityClass: "malware_distribution",
  tags: ["emotet"],
  threatGroupIds: ["tg_apt29"],
  campaignIds: [],
  internalObservation: false,
  isMassScanner: false,
  mitreTechniques: ["T1204.002"],
  description: "Emotet dropper observed in finance mailbox lure.",
};

const sources: Record<string, Source> = {
  src_sandbox: {
    id: "src_sandbox",
    name: "Sandbox triage",
    category: "vendor",
    reliability: 0.85,
    agreementWith: {},
    independentDimension: "sandbox",
    description: "",
  },
};

const evidence: Evidence[] = [
  {
    id: "ev_1",
    subjectId: "ind_1",
    subjectKind: "indicator",
    claimType: "sandbox_detonation",
    claimValue: "Office macro → curl → Emotet loader family.",
    sourceId: "src_sandbox",
    sourceConfidence: 0.9,
    observedAt: "2024-06-02T00:00:00Z",
    assertedAt: "2024-06-02T00:00:00Z",
    isTransitive: false,
    chainOfCustody: [{ at: "2024-06-02T00:00:00Z", by: "test", action: "create" }],
    signal: "supporting",
  },
];

describe("indicator brief agent tools", () => {
  it("resolves indicator and threat-group MITRE techniques", () => {
    const techniques = gatherMitreToolFacts({ indicator, threatGroups: [apt29] });
    const ids = techniques.map((t) => t.id);
    expect(ids).toContain("T1204.002");
    expect(ids).toContain("T1566.002");
    expect(ids).toContain("T1071.001");
    expect(techniques.find((t) => t.id === "T1204.002")?.attributedFrom).toBe("indicator");
    expect(techniques.find((t) => t.id === "T1566.002")?.groupName).toBe("APT29");
  });

  it("gathers document and sandbox evidence notes", () => {
    const notes = gatherDocumentToolEntries({ indicator, evidence, sources });
    expect(notes).toHaveLength(1);
    expect(notes[0]?.claimType).toBe("sandbox detonation");
    expect(notes[0]?.summary).toContain("Emotet");
  });

  it("packages agent tools for brief context", () => {
    const tools = runBriefAgentTools({
      indicator,
      threatGroups: [apt29],
      evidence,
      sources,
    });
    expect(tools.mitre.techniques.length).toBeGreaterThanOrEqual(3);
    expect(tools.mitre.byTactic.length).toBeGreaterThan(0);
    expect(tools.documents.analystDescription).toContain("Emotet");
    expect(tools.documents.evidenceNotes).toHaveLength(1);
    expect(tools.enrichment.planMode).toBe("standard");
    expect(tools.enrichment.available.length).toBeGreaterThan(0);
  });
});
