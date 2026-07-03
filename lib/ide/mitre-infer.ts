// Infer MITRE ATT&CK techniques from vendor enrichment claims — IOC lookup only,
// no org environment. Heuristic mapping from tags and claim summaries.

import type { EnrichmentResult } from "@/lib/enrichment/types";
import type { ActivityClass } from "@/lib/types";
import { suggestedTechniquesForActivity } from "@/lib/mitre";

const TAG_ACTIVITY_HINTS: Array<{ pattern: RegExp; activity: ActivityClass }> = [
  { pattern: /\bc2\b|command.?and.?control/i, activity: "c2" },
  { pattern: /phish/i, activity: "phishing_infrastructure" },
  { pattern: /scan|scanner|port.?scan/i, activity: "scanning" },
  { pattern: /malware|trojan|ransom/i, activity: "malware_distribution" },
  { pattern: /brute|credential/i, activity: "credential_harvesting" },
  { pattern: /exploit/i, activity: "exploit_kit" },
  { pattern: /ddos|denial/i, activity: "ddos" },
  { pattern: /exfil/i, activity: "exfiltration" },
];

function collectTagText(enrichment: EnrichmentResult): string {
  const parts: string[] = [];
  for (const source of enrichment.sources) {
    for (const claim of source.claims) {
      parts.push(claim.claimSummary);
      parts.push(claim.claimType);
      if (claim.hints?.tags?.length) parts.push(claim.hints.tags.join(" "));
      if (claim.signal === "supporting") parts.push("malicious");
    }
  }
  return parts.join(" ").toLowerCase();
}

export function inferActivityFromEnrichment(
  enrichment: EnrichmentResult
): ActivityClass {
  const haystack = collectTagText(enrichment);
  for (const hint of TAG_ACTIVITY_HINTS) {
    if (hint.pattern.test(haystack)) return hint.activity;
  }
  const maliciousSources = enrichment.sources.filter((s) =>
    s.claims.some((c) => c.signal === "supporting")
  );
  if (maliciousSources.length >= 2) return "malware_distribution";
  if (enrichment.indicatorType === "ip" && /scan/i.test(haystack)) return "scanning";
  return "unknown";
}

export function inferMitreTechniquesFromEnrichment(
  enrichment: EnrichmentResult
): { activityClass: ActivityClass; techniqueIds: string[] } {
  const activityClass = inferActivityFromEnrichment(enrichment);
  const techniqueIds = suggestedTechniquesForActivity(activityClass);
  return { activityClass, techniqueIds };
}
