// Requirements-driven collection coverage: given a priority intelligence
// requirement (PIR) and what the tenant can collect, work out which collection
// archetypes the PIR needs and which are missing — so a DARK requirement stops
// being a dead end and becomes "here's what would light it up."
//
// This is intelligence collection management, productized: what you need to know
// (PIRs) drives what you need to integrate (connectors/feeds). Pure + testable.

import type { IntegrationKind } from "./types";
import type { IRCondition, IntelligenceRequirement } from "./types";

export type CollectionArchetype =
  | "osint_reputation"
  | "commercial_intel"
  | "sector_sharing"
  | "vulnerability_intel"
  | "sandbox"
  | "dark_web"
  | "supply_chain";

interface ArchetypeSpec {
  label: string;
  /** Connector kinds that provide this collection. Empty = no connector exists
   *  yet — a true collection gap, not just an un-connected source. */
  connectorKinds: IntegrationKind[];
  /** Built into the platform (no connector needed) — never a gap. */
  builtin?: boolean;
  /** What to connect, in plain language, when it's a gap. */
  remedy: string;
}

export const COLLECTION_ARCHETYPES: Record<CollectionArchetype, ArchetypeSpec> = {
  osint_reputation: {
    label: "OSINT reputation",
    connectorKinds: ["virustotal", "abuseipdb", "greynoise", "alienvault_otx", "abuse_ch", "shodan"],
    builtin: true,
    remedy: "Baseline reputation enrichment is built in.",
  },
  commercial_intel: {
    label: "Commercial threat intelligence",
    connectorKinds: ["mandiant", "recorded_future"],
    remedy: "Connect a commercial intel feed (e.g. Mandiant or Recorded Future).",
  },
  sector_sharing: {
    label: "Sector sharing (ISAC / MISP)",
    connectorKinds: ["sector_isac", "misp"],
    remedy: "Connect your sector ISAC or a MISP instance.",
  },
  vulnerability_intel: {
    label: "Vulnerability intelligence",
    connectorKinds: [],
    builtin: true,
    remedy: "CVE / KEV / EPSS context is built in.",
  },
  sandbox: {
    label: "Sandbox detonation",
    connectorKinds: ["hatching_triage"],
    remedy: "Connect a sandbox (e.g. Hatching Triage) for behavioural coverage.",
  },
  dark_web: {
    label: "Dark-web & forum monitoring",
    connectorKinds: [],
    remedy: "No dark-web/forum source is available yet — this is a collection gap.",
  },
  supply_chain: {
    label: "Supply-chain / third-party risk",
    connectorKinds: [],
    remedy: "No supply-chain risk source is available yet — this is a collection gap.",
  },
};

const KEYWORD_ARCHETYPES: Array<{ re: RegExp; archetypes: CollectionArchetype[] }> = [
  { re: /supply.?chain|third.?part|vendor|service.?provider/i, archetypes: ["supply_chain"] },
  { re: /dark.?web|dark.?forum|underground|cybercrimin|\bforum\b|leak.?site|insider/i, archetypes: ["dark_web"] },
  { re: /ransom|initial access broker|\bIAB\b/i, archetypes: ["dark_web", "commercial_intel"] },
  { re: /\bapt\b|nation.?state|espionage|state.?sponsored/i, archetypes: ["commercial_intel", "sector_sharing"] },
  { re: /cve|vulnerab|exploit|\bkev\b/i, archetypes: ["vulnerability_intel"] },
  { re: /phish|malware|\bc2\b|command.and.control|botnet/i, archetypes: ["osint_reputation", "commercial_intel"] },
];

function archetypesFromCondition(condition: IRCondition): CollectionArchetype[] {
  switch (condition.kind) {
    case "threat_group_in":
    case "technique_in":
      return ["commercial_intel", "sector_sharing"];
    case "cve_linked":
    case "kev_linked":
      return ["vulnerability_intel"];
    case "indicator_type_in":
      return ["osint_reputation"];
    case "tag_in":
      return condition.values.flatMap((tag) =>
        KEYWORD_ARCHETYPES.filter((k) => k.re.test(tag)).flatMap((k) => k.archetypes)
      );
    case "activity_class_in":
      return condition.values.flatMap((value) => {
        if (/supply/i.test(value)) return ["supply_chain"] as CollectionArchetype[];
        if (/ransom/i.test(value)) return ["dark_web", "commercial_intel"] as CollectionArchetype[];
        return ["osint_reputation", "commercial_intel"] as CollectionArchetype[];
      });
  }
}

/** Collection archetypes this requirement needs, from its match rule when present
 *  and always from keyword signal in its name/description. */
export function neededArchetypesForRequirement(
  requirement: IntelligenceRequirement
): CollectionArchetype[] {
  const out = new Set<CollectionArchetype>();
  for (const condition of requirement.matchRule?.conditions ?? []) {
    for (const archetype of archetypesFromCondition(condition)) out.add(archetype);
  }
  const text = `${requirement.pir} ${requirement.description}`;
  for (const { re, archetypes } of KEYWORD_ARCHETYPES) {
    if (re.test(text)) for (const archetype of archetypes) out.add(archetype);
  }
  return [...out];
}

export interface CoverageGap {
  archetype: CollectionArchetype;
  label: string;
  remedy: string;
  /** True when a connector exists for this archetype (connect it); false when no
   *  source exists yet (a genuine collection gap to build/source). */
  connectorAvailable: boolean;
}

export interface RequirementCoverage {
  requirementId: string;
  needed: CollectionArchetype[];
  covered: CollectionArchetype[];
  gaps: CoverageGap[];
  fullyCovered: boolean;
}

/** Which needed archetypes are covered by what the tenant can collect, and which
 *  are gaps — with the plain-language remedy for each. */
export function recommendCoverageForRequirement(input: {
  requirement: IntelligenceRequirement;
  availableKinds: readonly IntegrationKind[];
}): RequirementCoverage {
  const available = new Set(input.availableKinds);
  const needed = neededArchetypesForRequirement(input.requirement);
  const covered: CollectionArchetype[] = [];
  const gaps: CoverageGap[] = [];

  for (const archetype of needed) {
    const spec = COLLECTION_ARCHETYPES[archetype];
    const isCovered =
      spec.builtin === true || spec.connectorKinds.some((kind) => available.has(kind));
    if (isCovered) {
      covered.push(archetype);
    } else {
      gaps.push({
        archetype,
        label: spec.label,
        remedy: spec.remedy,
        connectorAvailable: spec.connectorKinds.length > 0,
      });
    }
  }

  return {
    requirementId: input.requirement.id,
    needed,
    covered,
    gaps,
    fullyCovered: gaps.length === 0,
  };
}
