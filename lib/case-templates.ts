// §9.8 — case templates as starting points. Templates pre-populate the typical
// shape of a case for a common pattern: an opening summary, the analytical
// questions, and the action types that usually fire. Analysts can deviate.

import type { CaseTemplateKind } from "./types";

export interface CaseTemplate {
  kind: CaseTemplateKind;
  name: string;
  tagline: string;
  description: string;
  defaultSeverity: "routine" | "elevated" | "critical";
  /** Analytical questions to consider — pre-populated as the opening note. */
  analyticalQuestions: string[];
  /** ATT&CK techniques typically involved (shown as scaffolding). */
  attackTechniques: string[];
  /** Typical actions for this pattern (analyst still has to execute them). */
  typicalActions: string[];
}

export const CASE_TEMPLATES: CaseTemplate[] = [
  {
    kind: "phishing_infrastructure",
    name: "Phishing infrastructure investigation",
    tagline: "Sender / URL / redirect chain analysis with hunt + email-gateway action",
    description:
      "Investigation pattern for credential-phishing infrastructure. Pivots through sender domain, URL detonation, infrastructure overlap, and recipient identification.",
    defaultSeverity: "elevated",
    analyticalQuestions: [
      "Sender domain registration and age?",
      "URL redirect chain and landing-page characteristics?",
      "Infrastructure overlap with prior campaigns?",
      "Recipient population — was it targeted or broad?",
    ],
    attackTechniques: ["T1566.001 spearphishing attachment", "T1566.002 spearphishing link"],
    typicalActions: [
      "Block at email gateway",
      "Hunt for clicks across user authentication events",
      "Notify partners if pattern matches shared TLP:AMBER intel",
    ],
  },
  {
    kind: "ransomware_indicator",
    name: "Ransomware indicator analysis",
    tagline: "Malware family + deployment + lateral movement + exfil destinations",
    description:
      "Investigation pattern for ransomware indicators. Identifies the family, mapping deployment patterns, lateral-movement infrastructure, and exfiltration destinations.",
    defaultSeverity: "critical",
    analyticalQuestions: [
      "Malware family classification (sandbox + YARA + analyst hypothesis)?",
      "Deployment patterns observed in the wild?",
      "Typical lateral-movement infrastructure for this family?",
      "Known exfiltration destinations / staging hosts?",
    ],
    attackTechniques: ["T1486 data encrypted for impact", "T1078 valid accounts", "T1021 remote services"],
    typicalActions: [
      "EDR block on hash + behavioral",
      "SIEM hunt for known lateral movement TTPs",
      "Engage IR for crown-jewel scoping",
    ],
  },
  {
    kind: "nation_state_activity",
    name: "Suspected nation-state activity",
    tagline: "Attribution evidence + infrastructure overlap + campaign linkage",
    description:
      "Investigation pattern for suspected APT activity. Longer time horizon, attribution evidence chains, infrastructure overlap with known campaigns, and IR coordination.",
    defaultSeverity: "critical",
    analyticalQuestions: [
      "Attribution evidence and asserting source reliability?",
      "Infrastructure overlap with known APT campaigns?",
      "Tradecraft markers (TTPs, malware families, victim profile)?",
      "Operational tempo — single touch or sustained activity?",
    ],
    attackTechniques: ["T1190 exploit public-facing app", "T1078 valid accounts", "T1059 command and scripting"],
    typicalActions: [
      "Coordinate with IR before any destructive action",
      "Preserve evidence for potential law-enforcement engagement",
      "Sectoral notification via ISAC partner if appropriate",
    ],
  },
  {
    kind: "supply_chain_compromise",
    name: "Supply chain compromise",
    tagline: "Third-party indicator + internal dependency mapping + partner coord",
    description:
      "Investigation pattern for third-party / supply-chain indicators. Inventories internal usage of the affected vendor, identifies exposure paths, coordinates with the vendor and partners.",
    defaultSeverity: "critical",
    analyticalQuestions: [
      "Which internal systems consume the affected vendor / package?",
      "What's the exposure path (network, supply chain, identity)?",
      "What's the vendor's disclosure timeline?",
      "Are partners likely also affected?",
    ],
    attackTechniques: ["T1195 supply chain compromise", "T1199 trusted relationship"],
    typicalActions: [
      "Inventory affected systems via CMDB / SBOM",
      "Coordinate vendor engagement and patching window",
      "Notify partners under TLP:AMBER+STRICT",
    ],
  },
  {
    kind: "insider_threat",
    name: "Insider threat indication",
    tagline: "User activity + auth patterns + data access · HR / legal coordination",
    description:
      "Investigation pattern for potential insider threat. Different sensitivity considerations — typically requires HR coordination and may involve legal hold.",
    defaultSeverity: "critical",
    analyticalQuestions: [
      "User activity baseline vs anomaly characterization?",
      "Authentication and data-access patterns?",
      "What's the policy / contractual boundary involved?",
      "Has HR / legal been engaged?",
    ],
    attackTechniques: ["T1078 valid accounts", "T1530 data from cloud storage", "T1052 exfiltration over physical medium"],
    typicalActions: [
      "Engage HR / legal before any user-visible action",
      "Preserve evidence under legal hold",
      "Coordinate with insider-threat program if one exists",
    ],
  },
];

export function getTemplate(kind: CaseTemplateKind): CaseTemplate | undefined {
  return CASE_TEMPLATES.find((t) => t.kind === kind);
}
