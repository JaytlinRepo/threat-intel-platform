/**
 * Conditional disposition — the "what does it mean *here*?" layer.
 *
 * From an indicator's OWN intel (no tenant data), derive 0–2 grounded
 * "…especially if you run / expose X" clauses that tell the analyst WHERE this
 * IOC is most dangerous. This is deliberately conditional: Lookup is tenant-blind
 * (analyst_ide), so we never claim to know the user's environment — we infer, from
 * the IOC's own evidence, the conditions under which it matters most.
 *
 * Hard rule: emit nothing unless the signal is actually present. No fabrication.
 * Reads ONLY already-parsed enrichment (AbuseIPDB activity+disposition, CVE refs
 * from the platform corpus, ThreatFox malware family, Tor exit, mass-scanner) —
 * no scoring input, no network fetch (CVE refs are registry-cache only).
 */

import { isFailedLowImpactActivity } from "@/lib/connectors/abuseipdb-activity";
import { vendorClaimsFromEnrichment } from "@/lib/enrichment/apply";
import { abuseipdbContextFromEnrichment } from "@/lib/enrichment/abuseipdb-display";
import { cachedCveReferences, collectCveIdsFromClaims } from "@/lib/enrichment/cve-references";
import type { EnrichmentResult } from "@/lib/enrichment/types";

export interface ConditionalClause {
  /** Rendered markdown sentence. */
  text: string;
  /** Provenance tag — which signal fired (for tests / transparency, not shown). */
  source: string;
}

/** Malware family → a plain description of what it steals or attacks. Curated; a
 *  missing family yields no clause (we never guess). Keys are lowercased. */
const FAMILY_SURFACE: Record<string, string> = {
  "lumma stealer": "steals saved browser passwords and crypto wallets",
  lumma: "steals saved browser passwords and crypto wallets",
  redline: "steals saved browser passwords and crypto wallets",
  "redline stealer": "steals saved browser passwords and crypto wallets",
  vidar: "steals saved browser passwords and crypto wallets",
  raccoon: "steals saved browser passwords and crypto wallets",
  "cobalt strike": "lets attackers spread to other computers once one is infected",
  qakbot: "infects Windows PCs used for email and Office",
  qbot: "infects Windows PCs used for email and Office",
  emotet: "infects Windows PCs used for email and Office",
  trickbot: "steals online banking logins and spreads across Windows networks",
  icedid: "infects Windows PCs used for email and Office",
};

/** Parse the ThreatFox family from a `malware_association` claim summary of the
 *  form `ThreatFox: <threat_type> · <malware> (confidence NN%)`. */
function familyFromClaimSummary(summary: string): string | null {
  const mid = summary.split(" · ")[1];
  if (!mid) return null;
  const family = mid.replace(/\s*\(confidence[^)]*\)\s*$/i, "").trim();
  return family && family.toLowerCase() !== "unknown malware" ? family : null;
}

function cveClauses(enrichment: EnrichmentResult): ConditionalClause[] {
  const claims = vendorClaimsFromEnrichment(enrichment);
  const cveIds = collectCveIdsFromClaims(claims);
  if (cveIds.length === 0) return [];

  const out: ConditionalClause[] = [];
  for (const snap of cachedCveReferences(cveIds)) {
    const product = snap.kev?.product ?? snap.nvd?.product;
    const vendor = snap.kev?.vendorProject ?? snap.nvd?.vendorProject;
    if (!product) continue; // no product ⇒ can't phrase the condition ⇒ skip
    const asset = `${vendor ? `${vendor} ` : ""}${product}`.trim();

    const kev = Boolean(snap.kev);
    const ransomware = snap.kev?.knownRansomwareCampaignUse === "Known";
    const epssPct = snap.epss ? Math.round(snap.epss.epss * 100) : null;

    const severityLead = kev
      ? "attackers are actively using it right now"
      : epssPct !== null && epssPct >= 50
        ? `attackers are likely to try it (EPSS ${epssPct}%)`
        : "a known weakness";
    const ransomTail = ransomware ? ", and it has been used in ransomware attacks" : "";

    out.push({
      text: `Linked to ${snap.cveId}, a security flaw in **${asset}** — ${severityLead}${ransomTail}. This matters a lot if you use **${asset}**, and barely at all if you don't.`,
      source: `cve:${snap.cveId}${kev ? "+KEV" : ""}${ransomware ? "+ransomware" : ""}${epssPct !== null ? `+EPSS${epssPct}` : ""}`,
    });
  }
  return out;
}

function abuseClause(enrichment: EnrichmentResult): ConditionalClause | null {
  const context = abuseipdbContextFromEnrichment(enrichment);
  const profile = context?.activityProfile;
  const top = profile?.activities[0];
  if (!profile || !top) return null;

  if (isFailedLowImpactActivity(profile)) {
    const surface =
      top.type === "credential_bruteforce"
        ? "if you have remote logins like SSH, RDP, or VPN open to the internet"
        : "if you have anything open to the internet it can reach";
    return {
      text: `${top.label}. The reports show these attempts were blocked or failed, so this isn't a sign anyone has broken in — but it's worth a look ${surface}.`,
      source: `abuseipdb:${top.type}:failed`,
    };
  }

  const dispositionTail =
    profile.disposition === "succeeded"
      ? " Some reports suggest a few of these attempts got through."
      : profile.disposition === "mixed"
        ? " Reports are mixed on whether any of these attempts got through."
        : "";
  const surface =
    top.type === "web_app_attack"
      ? "if you run public websites or admin pages (like WordPress)"
      : top.type === "credential_bruteforce"
        ? "if you have remote logins like SSH, RDP, or VPN open to the internet"
        : top.type === "malware_c2"
          ? "if any of your machines are quietly reaching out to it"
          : "if you have anything open to the internet";
  return {
    text: `${top.label}.${dispositionTail} This is a bigger deal ${surface}.`,
    source: `abuseipdb:${top.type}:${profile.disposition}`,
  };
}

function malwareClause(enrichment: EnrichmentResult): ConditionalClause | null {
  const claims = vendorClaimsFromEnrichment(enrichment);
  for (const claim of claims) {
    if (claim.claimType !== "malware_association") continue;
    const family = familyFromClaimSummary(claim.claimSummary);
    if (!family) continue;
    const surface = FAMILY_SURFACE[family.toLowerCase()];
    if (!surface) continue;
    return {
      text: `Linked to ${family} — malware that ${surface}.`,
      source: `malware:${family}`,
    };
  }
  return null;
}

/**
 * Derive up to 2 conditional-disposition clauses from an indicator's enrichment.
 * Ordering: CVE and abuse (most specific / actionable) lead; malware family, Tor,
 * and mass-scanner fill remaining slots. Returns [] when nothing is grounded.
 */
export function deriveConditionalDisposition(
  enrichment: EnrichmentResult | null | undefined
): ConditionalClause[] {
  if (!enrichment) return [];

  const clauses: ConditionalClause[] = [];
  clauses.push(...cveClauses(enrichment));

  const abuse = abuseClause(enrichment);
  if (abuse) clauses.push(abuse);

  const malware = malwareClause(enrichment);
  if (malware) clauses.push(malware);

  const context = abuseipdbContextFromEnrichment(enrichment);
  if (context?.isTor) {
    clauses.push({
      text: "This is a Tor exit node. Most Tor traffic is just people staying private, but it's worth a closer look if it showed up on a login, checkout, or admin page.",
      source: "tor:exit",
    });
  }

  const massScanner =
    !malware &&
    vendorClaimsFromEnrichment(enrichment).some((c) => c.hints?.isMassScanner);
  if (massScanner) {
    clauses.push({
      text: "This is a mass scanner that constantly probes the whole internet. For most people it's just background noise — only worth a look if it reached a service you haven't patched.",
      source: "greynoise:mass-scanner",
    });
  }

  return clauses.slice(0, 2);
}
