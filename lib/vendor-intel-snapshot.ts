// Unified external vendor summary — deduplicated bullets plus source links.

import type { AbuseIPDBIndicatorContext } from "./connectors/abuseipdb-types";
import { entityRoute } from "./connectors/virustotal-enrichment";
import type { VirusTotalIndicatorContext } from "./enrichment/virustotal-display";
import type { EnrichmentResult } from "./enrichment/types";
import type { IndicatorOpenContext } from "./indicator-open-context";
import type { IndicatorType, IntegrationKind } from "./types";
import {
  buildVendorEnrichmentBriefFacts,
  vendorEnrichmentSourceLinks,
  vendorSourceHref,
} from "./vendor-enrichment-brief";
import { parseVtAnalysisStatsFromClaim } from "./vt-reputation";
import { associatedFileAssessmentBullets } from "./enrichment/associated-file-context";

export interface ExternalSourceLink {
  name: string;
  href: string;
}

export interface ExternalIntelSummary {
  bullets: string[];
  sourceLinks: ExternalSourceLink[];
}

const STRUCTURED_VENDOR_KINDS = new Set<IntegrationKind>(["virustotal", "abuseipdb"]);

/** Analyst-facing OTX bullet — pulse count + structured markers, never pulse titles. */
export function formatOtxAssessmentBullet(claimSummary: string): string {
  const cleaned = claimSummary
    .replace(/^OTX:\s*/i, "")
    .replace(/^AlienVault OTX:\s*/i, "")
    .split(" · ")
    .filter((segment) => !segment.includes("; "))
    .join(" · ")
    .trim();

  const parts: string[] = [];
  const pulseMatch = cleaned.match(/(\d+)\s+community pulse/i);
  if (pulseMatch) {
    parts.push(
      `${pulseMatch[1]} community pulse${pulseMatch[1] === "1" ? "" : "s"}`
    );
  }
  const malware = cleaned.match(/malware:\s*([^·]+)/i);
  if (malware) parts.push(`malware: ${malware[1].trim()}`);
  const adversary = cleaned.match(/adversary:\s*([^·]+)/i);
  if (adversary) parts.push(`adversary: ${adversary[1].trim()}`);
  const attack = cleaned.match(/ATT&CK:\s*([^·]+)/i);
  if (attack) parts.push(`ATT&CK: ${attack[1].trim()}`);
  if (/community false-positive flags/i.test(cleaned)) {
    parts.push("community false-positive flags");
  }

  if (parts.length === 0) {
    const lead = cleaned.split(" · ")[0]?.trim();
    return lead ? `OTX: ${lead}` : "OTX: community pulse membership";
  }
  return `OTX: ${parts.join(" · ")}`;
}

function bulletKey(text: string): string {
  return text.toLowerCase().replace(/\s+/g, " ").trim();
}

function pushBullet(bullets: string[], seen: Set<string>, text: string) {
  const key = bulletKey(text);
  if (!key || seen.has(key)) return;
  seen.add(key);
  bullets.push(text);
}

export function virustotalGuiUrl(value: string): string | undefined {
  const route = entityRoute(value);
  if (!route) return undefined;
  const trimmed = value.trim();
  if (route.startsWith("ip_addresses/")) {
    return `https://www.virustotal.com/gui/ip-address/${encodeURIComponent(trimmed)}`;
  }
  if (route.startsWith("domains/")) {
    return `https://www.virustotal.com/gui/domain/${encodeURIComponent(trimmed.toLowerCase())}`;
  }
  if (route.startsWith("files/")) {
    return `https://www.virustotal.com/gui/file/${route.split("/")[1]}`;
  }
  if (route.startsWith("urls/")) {
    return `https://www.virustotal.com/gui/url/${route.split("/")[1]}`;
  }
  return undefined;
}

export function abuseipdbGuiUrl(value: string): string | undefined {
  const trimmed = value.trim();
  if (!/^(\d{1,3}\.){3}\d{1,3}$/.test(trimmed)) return undefined;
  return `https://www.abuseipdb.com/check/${encodeURIComponent(trimmed)}`;
}

function vtReputationFacts(ctx: VirusTotalIndicatorContext): {
  clean: boolean;
  text?: string;
} {
  const stats = parseVtDetectionStats(ctx);
  if (stats) {
    const flagged = stats.malicious + stats.suspicious;
    if (flagged === 0) {
      return {
        clean: true,
        text: `No malicious detections across ${stats.total} VirusTotal analysis engines.`,
      };
    }
    const category = stats.category ? ` (${stats.category})` : "";
    // When we have a real malicious/suspicious split, show the breakdown rather
    // than the collapsed "flagged" total — otherwise this reads as inconsistent
    // next to the per-source decomposition ("16 malicious · 2 suspicious · 43
    // harmless"), even though 16 + 2 = 18. For the shorthand ratio form
    // ("12/72 detections") the number is a combined flagged count with no split,
    // so keep the accurate "flagged malicious or suspicious" phrasing there.
    if (stats.suspicious > 0) {
      return {
        clean: false,
        text: `${stats.malicious} malicious · ${stats.suspicious} suspicious of ${stats.total} VirusTotal engines${category}.`,
      };
    }
    return {
      clean: false,
      text: `${flagged} of ${stats.total} VirusTotal engines flagged malicious or suspicious${category}.`,
    };
  }

  const votes = ctx.metadata?.communityVotes;
  if (votes) {
    if (votes.malicious === 0 && votes.harmless === 0) {
      return { clean: true, text: "No VirusTotal community votes recorded." };
    }
    if (votes.malicious === 0) {
      return {
        clean: true,
        text: `Clean VirusTotal community reputation (${votes.harmless} harmless vote${votes.harmless === 1 ? "" : "s"}).`,
      };
    }
    return {
      clean: false,
      text: `${votes.malicious} malicious VirusTotal community vote${votes.malicious === 1 ? "" : "s"}.`,
    };
  }

  if (ctx.metadataSummary?.trim()) {
    const trimmed = ctx.metadataSummary.replace(/^VT:\s*/i, "").trim();
    if (/detection|malicious|suspicious|engine|vendor/i.test(trimmed)) {
      return { clean: false, text: `VirusTotal: ${trimmed}.` };
    }
  }

  return { clean: false };
}

/** Parse engine counts from VT metadata or common claim summary formats. */
function parseVtDetectionStats(ctx: VirusTotalIndicatorContext): {
  malicious: number;
  suspicious: number;
  total: number;
  category?: string;
} | null {
  const summary = ctx.metadataSummary?.replace(/^VT:\s*/i, "").trim();

  const ratioMatch = summary?.match(/(\d+)\s*\/\s*(\d+)\s*(?:detections?|engines?)/i);
  if (ratioMatch) {
    const malicious = Number(ratioMatch[1]);
    const total = Number(ratioMatch[2]);
    if (total > 0) {
      const categoryMatch = summary?.match(/(?:detections?|engines?)\s*,?\s*(.+)$/i);
      const category = categoryMatch?.[1]?.replace(/\.$/, "").trim();
      return {
        malicious,
        suspicious: 0,
        total,
        category: category && !/^\d/.test(category) ? category : undefined,
      };
    }
  }

  const vendorMatch = summary?.match(/(\d+)\s*\/\s*(\d+)\s*vendors?\s*flagged/i);
  if (vendorMatch) {
    return {
      malicious: Number(vendorMatch[1]),
      suspicious: 0,
      total: Number(vendorMatch[2]),
    };
  }

  const claimText =
    summary == null
      ? ""
      : /VirusTotal:/i.test(summary)
        ? summary
        : `VirusTotal: ${summary}`;
  const parsed = claimText ? parseVtAnalysisStatsFromClaim(claimText) : null;
  if (parsed) {
    return {
      malicious: parsed.malicious,
      suspicious: parsed.suspicious,
      total: parsed.malicious + parsed.suspicious + parsed.harmless + parsed.undetected,
    };
  }

  return null;
}

function abuseReputationFacts(ctx: AbuseIPDBIndicatorContext): {
  clean: boolean;
  text?: string;
} {
  if (ctx.abuseConfidenceScore === 0 && ctx.totalReports === 0) {
    return { clean: true };
  }
  const base = `${ctx.abuseConfidenceScore}% AbuseIPDB confidence from ${ctx.totalReports} report${ctx.totalReports === 1 ? "" : "s"}`;
  return {
    clean: false,
    text: `${base}${abuseDispositionClause(ctx.activityProfile)}.`,
  };
}

/**
 * Turn the classified activity profile into an agent-facing clause that qualifies a
 * high report count with WHAT the reports describe and whether the attempts landed.
 * The nuance the report count alone hides: a maxed-confidence IP with 200k reports
 * can be blocked/failing brute-force (lower real-world impact) rather than a
 * confirmed compromise. Empty when there's no usable disposition to add.
 */
function abuseDispositionClause(
  profile: AbuseIPDBIndicatorContext["activityProfile"]
): string {
  if (!profile) return "";
  const activityLabels = profile.activities.slice(0, 2).map((a) => a.label);
  const activityPhrase = activityLabels.length > 0 ? activityLabels.join(" + ") : "";

  if (profile.disposition === "failed") {
    return activityPhrase
      ? `, but the reported activity (${activityPhrase}) failed or was blocked — not a confirmed compromise`
      : `, but the reported attempts failed or were blocked — not a confirmed compromise`;
  }
  if (profile.disposition === "succeeded") {
    return activityPhrase
      ? `, and reports describe ${activityPhrase} that succeeded (possible compromise)`
      : `, and reports describe attempts that succeeded (possible compromise)`;
  }
  if (profile.disposition === "mixed" && activityPhrase) {
    return `, reported as ${activityPhrase} with mixed success`;
  }
  return activityPhrase ? `, reported as ${activityPhrase}` : "";
}

function collectHostingBullet(
  vt: VirusTotalIndicatorContext | null | undefined,
  abuse: AbuseIPDBIndicatorContext | null | undefined
): string | null {
  const country = vt?.metadata?.country ?? abuse?.countryCode;
  const org = vt?.metadata?.asOwner ?? abuse?.isp;
  const asn = vt?.metadata?.asn;
  const ptr = abuse?.domain;

  if (!country && !org && !asn && !ptr) return null;

  const parts: string[] = [];
  if (country) parts.push(country);
  if (org) parts.push(org);
  else if (asn != null) parts.push(`AS${asn}`);
  if (ptr && !org?.toLowerCase().includes(ptr.toLowerCase())) {
    parts.push(`PTR ${ptr}`);
  }

  return `Hosted in ${parts.join(" · ")}.`;
}

function stripVendorPrefix(summary: string, displayName: string): string {
  return summary
    .replace(new RegExp(`^${displayName}:\\s*`, "i"), "")
    .replace(/^VT:\s*/i, "")
    .trim();
}

export function buildExternalIntelSummary(input: {
  indicatorType: IndicatorType;
  indicatorValue: string;
  enrichment?: EnrichmentResult | null;
  virustotalContext?: VirusTotalIndicatorContext | null;
  abuseipdbContext?: AbuseIPDBIndicatorContext | null;
  enrichmentLines?: IndicatorOpenContext["enrichmentLines"];
}): ExternalIntelSummary {
  const { indicatorType, indicatorValue, enrichment, virustotalContext, abuseipdbContext, enrichmentLines = [] } =
    input;

  const bullets: string[] = [];
  const seen = new Set<string>();
  const sourceLinks: ExternalSourceLink[] = [];
  const seenSources = new Set<string>();

  const vtUrl = virustotalContext ? virustotalGuiUrl(indicatorValue) : undefined;
  if (vtUrl) {
    sourceLinks.push({ name: "VirusTotal", href: vtUrl });
    seenSources.add("virustotal");
  }

  const abuseUrl = abuseipdbContext ? abuseipdbGuiUrl(indicatorValue) : undefined;
  if (abuseUrl) {
    sourceLinks.push({ name: "AbuseIPDB", href: abuseUrl });
    seenSources.add("abuseipdb");
  }

  const vtRep = virustotalContext ? vtReputationFacts(virustotalContext) : null;
  const abuseRep = abuseipdbContext ? abuseReputationFacts(abuseipdbContext) : null;

  const vtPresent = Boolean(virustotalContext);
  const abusePresent = Boolean(abuseipdbContext);
  const bothClean = (vtRep?.clean ?? true) && (abuseRep?.clean ?? true) && (vtPresent || abusePresent);

  if (bothClean && (vtPresent || abusePresent)) {
    pushBullet(
      bullets,
      seen,
      vtPresent && abusePresent
        ? "No malicious detections or abuse reports from external sources."
        : vtPresent
          ? vtRep!.text ?? "No malicious detections from external sources."
          : "No AbuseIPDB abuse reports (0% confidence)."
    );
  } else {
    if (vtRep?.text && !vtRep.clean) pushBullet(bullets, seen, vtRep.text);
    else if (vtRep?.text && vtRep.clean && !abusePresent) pushBullet(bullets, seen, vtRep.text);
    if (abuseRep?.text) pushBullet(bullets, seen, abuseRep.text);
    else if (abuseRep?.clean && abusePresent && !vtPresent) {
      pushBullet(bullets, seen, "No AbuseIPDB abuse reports (0% confidence).");
    }
  }

  const hosting = collectHostingBullet(virustotalContext, abuseipdbContext);
  if (hosting) pushBullet(bullets, seen, hosting);

  if (abuseipdbContext && abuseipdbContext.categorySummary.length > 0) {
    const categories = abuseipdbContext.categorySummary
      .slice(0, 3)
      .map((c) => c.name)
      .join(", ");
    pushBullet(bullets, seen, `Abuse categories reported: ${categories}.`);
  }

  if (virustotalContext && virustotalContext.peers.length > 0) {
    pushBullet(
      bullets,
      seen,
      `${virustotalContext.peers.length} associated indicator${virustotalContext.peers.length === 1 ? "" : "s"} in passive DNS.`
    );
  }

  if (abuseipdbContext?.isTor) {
    pushBullet(bullets, seen, "Flagged as Tor exit node.");
  }
  if (abuseipdbContext?.isWhitelisted) {
    pushBullet(bullets, seen, "Whitelisted in AbuseIPDB.");
  }

  for (const source of enrichment?.sources ?? []) {
    if (STRUCTURED_VENDOR_KINDS.has(source.kind)) continue;
    if (source.status !== "success" || source.claims.length === 0) continue;
    const reputation = source.claims.find((c) => c.claimType === "reputation_assertion");
    const claim = reputation ?? source.claims[0];
    if (!claim) continue;
    const text =
      source.kind === "alienvault_otx"
        ? formatOtxAssessmentBullet(claim.claimSummary)
        : stripVendorPrefix(claim.claimSummary, source.displayName);
    pushBullet(bullets, seen, text);

    // Associated-file co-occurrence (hash · date · family) — context for the
    // Instant Assessment + agent, never treated as a malice verdict.
    for (const fileClaim of source.claims) {
      for (const line of associatedFileAssessmentBullets(fileClaim)) {
        pushBullet(bullets, seen, line);
      }
    }

    const href = vendorSourceHref(
      source.kind,
      indicatorType,
      indicatorValue,
      claim.externalId
    );
    if (href && !seenSources.has(source.kind)) {
      sourceLinks.push({ name: source.displayName, href });
      seenSources.add(source.kind);
    } else if (!seenSources.has(source.kind)) {
      seenSources.add(source.kind);
    }
  }

  for (const link of vendorEnrichmentSourceLinks(
    buildVendorEnrichmentBriefFacts(enrichment, indicatorType, indicatorValue)
  )) {
    if (seenSources.has(link.name.toLowerCase())) continue;
    sourceLinks.push(link);
    seenSources.add(link.name.toLowerCase());
  }

  if (bullets.length === 0 && enrichmentLines.length > 0) {
    for (const line of enrichmentLines) {
      const colon = line.indexOf(":");
      if (colon <= 0) continue;
      const name = line.slice(0, colon).trim();
      const text = stripVendorPrefix(line.slice(colon + 1).trim(), name);
      pushBullet(bullets, seen, text);
    }
  }

  if (bullets.length === 0 && sourceLinks.length > 0) {
    pushBullet(bullets, seen, "External vendor profiles linked — enrichment detail pending.");
  }

  return { bullets, sourceLinks };
}

/** Bullets in `agentBullets` that are not already covered by external vendor facts. */
export function platformBriefBullets(agentBullets: string[], externalBullets: string[]): string[] {
  const externalKeys = new Set(externalBullets.map((b) => bulletKey(b)));
  return agentBullets.filter((b) => !externalKeys.has(bulletKey(b)));
}

export function mergeBulletLists(...lists: string[][]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const list of lists) {
    for (const line of list) {
      pushBullet(out, seen, line);
    }
  }
  return out;
}
