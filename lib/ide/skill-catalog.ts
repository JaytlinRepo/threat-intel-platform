/**
 * Platform skill catalog — discoverable packages analysts can install into
 * their Skills connector. Shape mirrors Claude Agent Skills: kebab `name`,
 * a description that says what + when to use, and a markdown `body`
 * (SKILL.md instructions). No scripts/VM — Lookup skills are recommend-only.
 */

export type SkillCatalogEntry = {
  id: string;
  /** Slash id — lowercase, hyphens (e.g. phishing-triage → /phishing-triage). */
  name: string;
  /** What it does and when to fire — the matching contract. */
  description: string;
  /** SKILL.md body: procedures the agent loads only after a match. */
  body: string;
  publisher: string;
};

export const SKILL_CATALOG: readonly SkillCatalogEntry[] = [
  {
    id: "phishing-triage",
    name: "phishing-triage",
    description:
      "Triage suspicious phishing URLs, emails, or lures. Use when the analyst asks about phishing, credential harvest, spoofed senders, or lure links.",
    publisher: "Intellescope",
    body: `# Phishing triage

## Quick start
Normalize artifacts first, then enrich infrastructure, then recommend — do not auto-enforce.

## Steps
1. Normalize URL/email artifacts (redirects, encoded links, headers, display-name mismatch).
2. Check domain age, hosting, certificate, and WHOIS for the final destination.
3. Compare session/vendor enrichment and public reporting for the same infrastructure.
4. Attribute to a campaign or threat group only when evidence supports it.
5. Recommend next steps (block, monitor, escalate). Analyst decides.

## Output
Summary · Artifacts · Infra findings · Attribution (if any) · Recommended actions
`,
  },
  {
    id: "new-domain-investigation",
    name: "new-domain-investigation",
    description:
      "Investigate a newly registered or newly observed domain (WHOIS, passive DNS, hosting). Use when the analyst mentions new domain, domain age, registration, or freshly registered infrastructure.",
    publisher: "Intellescope",
    body: `# New-domain investigation

## Steps
1. Confirm registration date, registrar, and name servers.
2. Pull passive DNS / historical resolutions and certificate-transparency hits.
3. Check hosting ASN, shared neighbors, and mass-scanner / benign-service labels.
4. Search for reporting that names this domain or overlapping infra.
5. Summarize confidence and what would change your mind — recommend; analyst decides.
`,
  },
  {
    id: "hash-malware-triage",
    name: "hash-malware-triage",
    description:
      "Triage a file hash (MD5/SHA1/SHA256) for malware family, sandbox, and reputation. Use when the analyst pastes a hash or asks about sample, malware family, or detonation.",
    publisher: "Intellescope",
    body: `# Hash / malware triage

## Steps
1. Confirm hash type and normalize casing.
2. Pull vendor reputation and multi-engine detections (when available in session enrichment).
3. Note malware family / threat labels only as vendor claims — not platform conclusions.
4. Check related filenames, submissions, and linked network IOCs if present.
5. Recommend containment or further analysis. Do not auto-enforce.
`,
  },
  {
    id: "cve-context",
    name: "cve-context",
    description:
      "Pull structured CVE / vulnerability context and related platform links. Use when the analyst asks about a CVE id, exploitability, or whether an indicator ties to a vulnerability.",
    publisher: "Intellescope",
    body: `# CVE context

## Steps
1. Identify the CVE id (or ask which CVE if ambiguous).
2. Summarize severity, affected products, and known exploitation only from structured sources.
3. Tie to the open lookup session only when evidence links the IOC to that CVE.
4. Recommend patch / detect / monitor options — analyst decides.
`,
  },
  {
    id: "email-header-triage",
    name: "email-header-triage",
    description:
      "Walk Received headers, auth results (SPF/DKIM/DMARC), and spoof indicators. Use when the analyst pastes email headers or asks about mail authenticity or relay path.",
    publisher: "Intellescope",
    body: `# Email header triage

## Steps
1. Parse From / Reply-To / Return-Path mismatches.
2. Walk Received hops; note first untrusted hop and originating IP/ASN if present.
3. Read SPF / DKIM / DMARC authentication results and alignment.
4. Flag lookalike domains and brand impersonation with evidence.
5. Recommend quarantine, release, or escalate — never auto-enforce.
`,
  },
];

export function findSkillCatalogEntry(idOrName: string): SkillCatalogEntry | undefined {
  const key = idOrName.trim().toLowerCase().replace(/^\//, "");
  return SKILL_CATALOG.find((entry) => entry.id === key || entry.name === key);
}

export function searchSkillCatalog(query: string): SkillCatalogEntry[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...SKILL_CATALOG];
  return SKILL_CATALOG.filter((entry) => {
    const hay = `${entry.name} ${entry.description} ${entry.publisher}`.toLowerCase();
    return hay.includes(q) || q.split(/\s+/).every((token) => hay.includes(token));
  });
}
