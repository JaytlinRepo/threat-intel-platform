import { describe, expect, it } from "vitest";
import { isThreatActorQueryCandidate } from "@/lib/ide/threat-actor-detect";
import {
  buildMitreGroupIndex,
  resolveMitreGroup,
  type MitreGroupIndex,
} from "@/lib/enrichment/mitre-attack-groups";
import { buildThreatActorDossier } from "@/lib/ide/threat-actor-dossier";
import type { ThreatGroup } from "@/lib/types";

describe("isThreatActorQueryCandidate", () => {
  it("nominates unambiguous actor designators", () => {
    for (const v of ["APT29", "apt-29", "APT 41", "UNC2452", "FIN7", "TA505", "G0016"]) {
      expect(isThreatActorQueryCandidate(v)).toBe(true);
    }
  });

  it("rejects indicators, CVEs, and freeform names", () => {
    for (const v of [
      "1.2.3.4",
      "evil.example.com",
      "d41d8cd98f00b204e9800998ecf8427e",
      "http://evil.test/x",
      "CVE-2021-44228",
      "Cobalt Strike",
      "Sandworm",
    ]) {
      expect(isThreatActorQueryCandidate(v)).toBe(false);
    }
  });
});

const STIX_BUNDLE = [
  {
    id: "intrusion-set--1",
    type: "intrusion-set",
    name: "APT29",
    description: "[APT29](https://x) is a threat group. (Citation: Foo)",
    x_mitre_aliases: ["APT29", "Cozy Bear", "Midnight Blizzard"],
    external_references: [
      { source_name: "mitre-attack", external_id: "G0016", url: "https://attack.mitre.org/groups/G0016/" },
    ],
  },
  { id: "malware--1", type: "malware", name: "WellMess" },
  { id: "attack-pattern--1", type: "attack-pattern", name: "Spearphishing Link" },
  { id: "rel--1", type: "relationship", relationship_type: "uses", source_ref: "intrusion-set--1", target_ref: "malware--1" },
  { id: "rel--2", type: "relationship", relationship_type: "uses", source_ref: "intrusion-set--1", target_ref: "attack-pattern--1" },
  {
    id: "intrusion-set--2",
    type: "intrusion-set",
    name: "Deprecated Group",
    x_mitre_deprecated: true,
    external_references: [{ source_name: "mitre-attack", external_id: "G9999" }],
  },
];

describe("buildMitreGroupIndex / resolveMitreGroup", () => {
  const index: MitreGroupIndex = buildMitreGroupIndex(STIX_BUNDLE as never);

  it("indexes an intrusion-set by name and every alias", () => {
    const byName = resolveMitreGroup(["APT29"], index);
    const byAlias = resolveMitreGroup(["cozy bear"], index);
    const byCode = index.get("g0016") ?? null;
    expect(byName?.attackId).toBe("G0016");
    expect(byAlias?.attackId).toBe("G0016");
    // G-code is not a name/alias key, so resolve happens via name/alias only.
    expect(byCode).toBeNull();
    expect(byName?.software).toEqual(["WellMess"]);
    expect(byName?.techniques).toEqual(["Spearphishing Link"]);
    expect(byName?.description).not.toContain("Citation");
    expect(byName?.description).not.toContain("](");
  });

  it("skips deprecated and revoked groups", () => {
    expect(resolveMitreGroup(["Deprecated Group"], index)).toBeNull();
  });

  it("returns null for an unknown query", () => {
    expect(resolveMitreGroup(["Nonexistent Actor"], index)).toBeNull();
  });
});

const LOCAL_GROUP: ThreatGroup = {
  id: "tg_1",
  canonicalName: "Cozy Bear",
  aliases: ["The Dukes"],
  motivation: "Espionage",
  origin: "Russia",
  active: true,
};

describe("buildThreatActorDossier", () => {
  const index = buildMitreGroupIndex(STIX_BUNDLE as never);

  it("resolves via MITRE and overlays tenant curation", async () => {
    const dossier = await buildThreatActorDossier("APT29", {
      mitreIndex: index,
      localGroups: [LOCAL_GROUP],
    });
    expect(dossier.found).toBe(true);
    expect(dossier.group?.attackId).toBe("G0016");
    expect(dossier.group?.name).toBe("APT29");
    // local curation resolved via the shared alias "Cozy Bear"
    expect(dossier.group?.motivation).toBe("Espionage");
    expect(dossier.group?.origin).toBe("Russia");
    expect(dossier.group?.active).toBe(true);
    expect(dossier.group?.aliases).toContain("The Dukes");
    expect(dossier.software).toEqual(["WellMess"]);
    expect(dossier.techniques).toEqual(["Spearphishing Link"]);
  });

  it("loads tenant-linked indicators for a curated group", async () => {
    const dossier = await buildThreatActorDossier("Cozy Bear", {
      mitreIndex: index,
      localGroups: [LOCAL_GROUP],
      loadLinkedIndicators: async (groupId) => {
        expect(groupId).toBe("tg_1");
        return [{ indicatorId: "i1", type: "ip", value: "1.2.3.4" }];
      },
    });
    expect(dossier.linkedIndicators).toHaveLength(1);
    expect(dossier.linkedIndicators[0]?.value).toBe("1.2.3.4");
  });

  it("returns found:false when neither MITRE nor local matches", async () => {
    const dossier = await buildThreatActorDossier("Unknown Group", {
      mitreIndex: index,
      localGroups: [],
    });
    expect(dossier.found).toBe(false);
    expect(dossier.group).toBeNull();
  });
});
