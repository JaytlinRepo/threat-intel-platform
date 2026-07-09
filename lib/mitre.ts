// MITRE ATT&CK technique catalog — curated subset, ~25 techniques covering the
// activity classes the prototype's indicators carry. Production replaces this
// with the full STIX bundle (1,200+ techniques + sub-techniques) ingested
// from attack.mitre.org. The catalog stays separate from the indicator type
// so the indicator only carries technique *IDs* — one source of truth for
// names, tactics, and the canonical URL.
//
// Indicators reference techniques by ID (e.g. "T1566.001"). Renderers call
// lookupTechnique(id) to resolve to a TechniqueRef with name + tactic. If
// the ID isn't in the catalog (e.g. a new technique not yet seeded), the
// helper returns a "pass-through" ref so the UI still shows the ID rather
// than dropping it silently.
//
// No store reads, no side effects. Tested by tests/mitre.test.ts.

import type { ActivityClass } from "./types";

export type AttackTactic =
  | "reconnaissance"
  | "resource-development"
  | "initial-access"
  | "execution"
  | "persistence"
  | "privilege-escalation"
  | "defense-evasion"
  | "credential-access"
  | "discovery"
  | "lateral-movement"
  | "collection"
  | "command-and-control"
  | "exfiltration"
  | "impact";

export interface TechniqueRef {
  id: string;
  name: string;
  tactic: AttackTactic;
}

// Human-readable tactic labels. The enum values match MITRE's slugs (used in
// URLs); the labels are for display.
export const TACTIC_LABEL: Record<AttackTactic, string> = {
  reconnaissance: "Reconnaissance",
  "resource-development": "Resource development",
  "initial-access": "Initial access",
  execution: "Execution",
  persistence: "Persistence",
  "privilege-escalation": "Privilege escalation",
  "defense-evasion": "Defense evasion",
  "credential-access": "Credential access",
  discovery: "Discovery",
  "lateral-movement": "Lateral movement",
  collection: "Collection",
  "command-and-control": "Command & control",
  exfiltration: "Exfiltration",
  impact: "Impact",
};

// Curated catalog. Each entry is the technique ID, the canonical name, and the
// primary tactic. Sub-techniques (T1566.001) use the parent tactic.
const CATALOG: TechniqueRef[] = [
  // Reconnaissance / scanning
  { id: "T1595", name: "Active Scanning", tactic: "reconnaissance" },
  { id: "T1595.001", name: "Scanning IP Blocks", tactic: "reconnaissance" },
  { id: "T1595.002", name: "Vulnerability Scanning", tactic: "reconnaissance" },

  // Initial access — phishing + exploit
  { id: "T1566", name: "Phishing", tactic: "initial-access" },
  { id: "T1566.001", name: "Spearphishing Attachment", tactic: "initial-access" },
  { id: "T1566.002", name: "Spearphishing Link", tactic: "initial-access" },
  { id: "T1566.003", name: "Spearphishing via Service", tactic: "initial-access" },
  { id: "T1190", name: "Exploit Public-Facing Application", tactic: "initial-access" },
  { id: "T1189", name: "Drive-by Compromise", tactic: "initial-access" },

  // Execution — exploit kits / user execution
  { id: "T1203", name: "Exploitation for Client Execution", tactic: "execution" },
  { id: "T1204", name: "User Execution", tactic: "execution" },
  { id: "T1204.001", name: "Malicious Link", tactic: "execution" },
  { id: "T1204.002", name: "Malicious File", tactic: "execution" },

  // Credential access
  { id: "T1110", name: "Brute Force", tactic: "credential-access" },
  { id: "T1539", name: "Steal Web Session Cookie", tactic: "credential-access" },
  { id: "T1056", name: "Input Capture", tactic: "credential-access" },

  // Lateral movement
  { id: "T1021", name: "Remote Services", tactic: "lateral-movement" },
  { id: "T1021.001", name: "Remote Desktop Protocol", tactic: "lateral-movement" },
  { id: "T1021.002", name: "SMB/Windows Admin Shares", tactic: "lateral-movement" },

  // Command and control
  { id: "T1071", name: "Application Layer Protocol", tactic: "command-and-control" },
  { id: "T1071.001", name: "Web Protocols", tactic: "command-and-control" },
  { id: "T1071.004", name: "DNS", tactic: "command-and-control" },
  { id: "T1573", name: "Encrypted Channel", tactic: "command-and-control" },
  { id: "T1573.002", name: "Asymmetric Cryptography", tactic: "command-and-control" },

  // Collection
  { id: "T1560", name: "Archive Collected Data", tactic: "collection" },

  // Exfiltration
  { id: "T1041", name: "Exfiltration Over C2 Channel", tactic: "exfiltration" },
  { id: "T1567", name: "Exfiltration Over Web Service", tactic: "exfiltration" },

  // Impact
  { id: "T1498", name: "Network Denial of Service", tactic: "impact" },
  { id: "T1499", name: "Endpoint Denial of Service", tactic: "impact" },
];

const CATALOG_BY_ID = new Map(CATALOG.map((t) => [t.id, t]));

/**
 * Resolve a technique ID to a TechniqueRef. If the ID isn't catalogued,
 * returns a pass-through ref so the UI can still surface the raw ID rather
 * than dropping it. Tactic falls back to "execution" (the most neutral) so
 * unknown IDs render in a sensible group.
 */
export function lookupTechnique(id: string): TechniqueRef {
  return (
    CATALOG_BY_ID.get(id) ?? {
      id,
      name: id,
      tactic: "execution",
    }
  );
}

/**
 * Group an array of technique IDs by tactic, preserving catalogue order
 * within each tactic. Returns tactics in the canonical kill-chain order so
 * the UI reads left-to-right from reconnaissance through impact.
 */
export function groupTechniquesByTactic(ids: string[]): Array<{
  tactic: AttackTactic;
  techniques: TechniqueRef[];
}> {
  const byTactic = new Map<AttackTactic, TechniqueRef[]>();
  for (const id of ids) {
    const ref = lookupTechnique(id);
    const list = byTactic.get(ref.tactic) ?? [];
    list.push(ref);
    byTactic.set(ref.tactic, list);
  }
  // Preserve kill-chain order in the output, regardless of which tactics
  // are present in the input.
  const tacticOrder = Object.keys(TACTIC_LABEL) as AttackTactic[];
  return tacticOrder
    .filter((t) => byTactic.has(t))
    .map((tactic) => ({ tactic, techniques: byTactic.get(tactic)! }));
}

/** Canonical MITRE URL for a technique. Sub-techniques resolve to their parent
 *  page with an anchor — matches what attack.mitre.org actually serves. */
export function mitreUrl(id: string): string {
  const [parent, sub] = id.split(".");
  return sub
    ? `https://attack.mitre.org/techniques/${parent}/${sub}/`
    : `https://attack.mitre.org/techniques/${parent}/`;
}

/**
 * Suggest techniques for an activity class. Used by the submission coach and
 * (in production) by automated tagging on ingest. Returns IDs — the catalog
 * resolves them to refs.
 */
export function suggestedTechniquesForActivity(activity: ActivityClass): string[] {
  switch (activity) {
    case "c2":
      return ["T1071.001", "T1071.004", "T1573.002"];
    case "scanning":
      return ["T1595.001", "T1595.002"];
    case "phishing_infrastructure":
      return ["T1566.001", "T1566.002", "T1566.003"];
    case "credential_harvesting":
      return ["T1110", "T1539", "T1056"];
    case "malware_distribution":
      return ["T1204.001", "T1204.002", "T1189"];
    case "exploit_kit":
      return ["T1190", "T1203"];
    case "lateral_movement":
      return ["T1021.001", "T1021.002"];
    case "exfiltration":
      return ["T1041", "T1567"];
    case "ddos":
      return ["T1498", "T1499"];
    case "unknown":
      return [];
  }
}
