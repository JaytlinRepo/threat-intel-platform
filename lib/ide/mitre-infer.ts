// Infer MITRE ATT&CK techniques from vendor enrichment claims — IOC lookup only,
// no org environment. Activity class is coarse; technique IDs are chosen from
// claim text, tags, and claim types so two indicators with different vendor
// context do not receive an identical boilerplate list.

import type { EnrichmentResult } from "@/lib/enrichment/types";
import type { ActivityClass, ClaimType } from "@/lib/types";
import { suggestedTechniquesForActivity } from "@/lib/mitre";

function normalizeInferenceHaystack(raw: string): string {
  // VirusTotal appends "last scanned <date>" on every IP — not scanning activity.
  return raw.replace(/\blast scanned\b/gi, " ");
}

function parseVtMaliciousEngineCount(haystack: string): number {
  const match = haystack.match(/(\d+)\s+malicious/);
  return match ? Number(match[1]) : 0;
}

const TAG_ACTIVITY_HINTS: Array<{ pattern: RegExp; activity: ActivityClass }> = [
  { pattern: /\bc2\b|command.?and.?control/i, activity: "c2" },
  { pattern: /phish/i, activity: "phishing_infrastructure" },
  { pattern: /port.?scan|\bscanner\b|\bscanning\b/i, activity: "scanning" },
  { pattern: /malware|trojan|ransom/i, activity: "malware_distribution" },
  { pattern: /brute|credential/i, activity: "credential_harvesting" },
  { pattern: /exploit/i, activity: "exploit_kit" },
  { pattern: /ddos|denial/i, activity: "ddos" },
  { pattern: /exfil/i, activity: "exfiltration" },
];

interface EnrichmentSignals {
  haystack: string;
  claimTypes: Set<ClaimType>;
}

function collectEnrichmentSignals(enrichment: EnrichmentResult): EnrichmentSignals {
  const parts: string[] = [];
  const claimTypes = new Set<ClaimType>();
  for (const source of enrichment.sources) {
    for (const claim of source.claims) {
      parts.push(claim.claimSummary);
      parts.push(claim.claimType);
      claimTypes.add(claim.claimType);
      if (claim.hints?.tags?.length) parts.push(claim.hints.tags.join(" "));
      if (claim.signal === "supporting") parts.push("malicious");
    }
  }
  return {
    haystack: normalizeInferenceHaystack(parts.join(" ").toLowerCase()),
    claimTypes,
  };
}

export function inferActivityFromEnrichment(
  enrichment: EnrichmentResult
): ActivityClass {
  const { haystack } = collectEnrichmentSignals(enrichment);
  const hasSupportingReputation = enrichment.sources.some((source) =>
    source.claims.some(
      (claim) => claim.claimType === "reputation_assertion" && claim.signal === "supporting"
    )
  );

  // Tor exits accumulate phishing/spam AbuseIPDB categories as collateral.
  // Prefer scanning / credential language over phishing_infrastructure so
  // promoted inventory (and Lookup) don't silently fail PIR rules written
  // against activity_class_in:scanning.
  if (/\btor[\s-]?exit\b|present in tor project exit list/i.test(haystack)) {
    if (/brute|credential/i.test(haystack)) return "credential_harvesting";
    if (
      /port.?scan|\bscanner\b|\bscanning\b|web.?app.?attack|bad web bot|hacking/i.test(
        haystack
      )
    ) {
      return "scanning";
    }
    return "scanning";
  }

  for (const hint of TAG_ACTIVITY_HINTS) {
    if (hint.pattern.test(haystack)) return hint.activity;
  }
  if (hasSupportingReputation && parseVtMaliciousEngineCount(haystack) >= 3) {
    return "malware_distribution";
  }
  const maliciousSources = enrichment.sources.filter((s) =>
    s.claims.some((c) => c.signal === "supporting")
  );
  if (maliciousSources.length >= 2) return "malware_distribution";
  if (enrichment.indicatorType === "ip" && /port.?scan|\bscanner\b/i.test(haystack)) {
    return "scanning";
  }
  return "unknown";
}

function addTechniques(selected: string[], ...ids: string[]): void {
  for (const id of ids) {
    if (!selected.includes(id)) selected.push(id);
  }
}

function extractTtpIdsFromText(haystack: string): string[] {
  const matches = haystack.match(/\bt\d{4}(?:\.\d{3})?\b/gi) ?? [];
  return [...new Set(matches.map((id) => id.toUpperCase()))];
}

/** Pick techniques from enrichment-specific signals instead of a fixed activity list. */
export function inferTechniqueIdsFromEnrichment(
  enrichment: EnrichmentResult,
  activityClass: ActivityClass
): string[] {
  const { haystack, claimTypes } = collectEnrichmentSignals(enrichment);
  const selected: string[] = [];

  if (/port.?scan|ip blocks/i.test(haystack)) addTechniques(selected, "T1595.001");
  if (/vuln|vulnerability.?scan/i.test(haystack)) addTechniques(selected, "T1595.002");
  if (/active scan/i.test(haystack)) addTechniques(selected, "T1595");

  if (/\bdns\b|dns tunnel/i.test(haystack)) addTechniques(selected, "T1071.004");
  if (/https?|web protocol|beacon/i.test(haystack)) addTechniques(selected, "T1071.001");
  if (/encrypt|tls|ssl|asymmetric/i.test(haystack)) addTechniques(selected, "T1573.002");

  if (/spearphish|malicious attach/i.test(haystack)) addTechniques(selected, "T1566.001");
  if (/phish.*link|malicious link/i.test(haystack)) addTechniques(selected, "T1566.002");
  if (/phish/i.test(haystack)) addTechniques(selected, "T1566.003");

  if (/brute|password spray/i.test(haystack)) addTechniques(selected, "T1110");
  if (/session cookie|cookie steal/i.test(haystack)) addTechniques(selected, "T1539");
  if (/keylog|input capture/i.test(haystack)) addTechniques(selected, "T1056");

  if (/exfil|data staging/i.test(haystack)) addTechniques(selected, "T1041");
  if (/cloud exfil|web service exfil/i.test(haystack)) addTechniques(selected, "T1567");

  if (/ddos|denial.of.service|flood/i.test(haystack)) addTechniques(selected, "T1498", "T1499");

  if (/exploit|cve|public.facing/i.test(haystack)) addTechniques(selected, "T1190");
  if (/client execution|rce/i.test(haystack)) addTechniques(selected, "T1203");

  if (/rdp|remote desktop/i.test(haystack)) addTechniques(selected, "T1021.001");
  if (/smb|admin shares/i.test(haystack)) addTechniques(selected, "T1021.002");

  if (/drive.by/i.test(haystack)) addTechniques(selected, "T1189");
  if (/malicious file|payload drop/i.test(haystack)) addTechniques(selected, "T1204.002");
  if (/malicious link/i.test(haystack)) addTechniques(selected, "T1204.001");
  if (/malware|trojan/i.test(haystack)) addTechniques(selected, "T1204.002");
  if (parseVtMaliciousEngineCount(haystack) >= 3) {
    addTechniques(selected, "T1204.002", "T1189");
  }
  if (/portmap|dynamic.?dns|tunnel/i.test(haystack)) addTechniques(selected, "T1071.001");

  if (claimTypes.has("sandbox_detonation")) addTechniques(selected, "T1204.002");
  if (claimTypes.has("yara_match") || claimTypes.has("sigma_match")) {
    addTechniques(selected, "T1204.002");
  }
  if (claimTypes.has("ttp_observation")) {
    addTechniques(selected, ...extractTtpIdsFromText(haystack));
  }

  if (selected.length > 0) {
    return selected;
  }

  if (activityClass === "scanning" && /port.?scan|\bscanner\b/i.test(haystack)) {
    return ["T1595.001"];
  }
  if (activityClass === "c2") {
    return ["T1071.001"];
  }

  const fallback = suggestedTechniquesForActivity(activityClass);
  return fallback.length > 0 ? [fallback[0]!] : [];
}

export function inferMitreTechniquesFromEnrichment(
  enrichment: EnrichmentResult
): { activityClass: ActivityClass; techniqueIds: string[] } {
  const activityClass = inferActivityFromEnrichment(enrichment);
  const techniqueIds = inferTechniqueIdsFromEnrichment(enrichment, activityClass);
  return { activityClass, techniqueIds };
}
