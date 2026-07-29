/**
 * Entity-legitimacy prior — the "how established is this host" axis, orthogonal
 * to severity. Its one honest input is domain registration age: attacker-owned
 * infrastructure is overwhelmingly freshly registered, while a decade-old domain
 * is far more likely a legitimate entity that (if flagged at all) was compromised
 * rather than adversary-built. That single fact is the cheapest, highest-signal
 * legitimacy tell — and it is the ONLY legitimacy dimension that actually flows
 * into the pure engine today (via the RDAP `whois_record` connector).
 *
 * What this module deliberately does NOT do: it does not read ASN stability, mail
 * / DNS authentication posture (MX/SPF/DMARC), or commercial top-list membership
 * (Tranco/Umbrella/Majestic) — none of those are observed in evidence today, and
 * inventing them would be fabricating a legitimacy score. When the age is unknown
 * or sits in the ambiguous middle band, the classifier returns null; there is no
 * "unknown" posture surfaced (mirrors the no-unknown-bucket rule elsewhere).
 *
 * Purity: this reads the whois_record claim and NOTHING mutates the score. The
 * age signal already nudges the score inside the RDAP connector; this axis reads
 * the record back and names the posture — it never double-counts, never re-scores.
 */

import { isoDay } from "./scoring-temporal";
import type { EntityLegitimacy, Evidence, IndicatorType } from "./types";

export type { EntityLegitimacy, EntityLegitimacyClass } from "./types";

/** Long enough on record to weigh against adversary-ownership. A year+ of
 *  continuous registration is well beyond the lifespan of typical throwaway
 *  attacker infrastructure. */
export const ESTABLISHED_MIN_DAYS = 365;

/** Freshly registered — a classic phishing/malware tell. Matches the RDAP
 *  connector's own "recently-registered" supporting cutoff. */
export const RECENT_MAX_DAYS = 30;

const DAY_MS = 86_400_000;

/** Pull the absolute registration date out of a whois_record claim summary.
 *  Both RDAP formats carry `registered YYYY-MM-DD`:
 *    "Domain registered 2026-01-15 — only 3 days old"   (supporting)
 *    "Domain registered 2025-10-01 (118 days old)"      (neutral)
 *  We read the ABSOLUTE date and recompute age against the scoring clock, so a
 *  stale embedded day-count never drifts the posture. */
function parseRegisteredDay(claimValue: string): string | null {
  const m = claimValue.match(/registered\s+(\d{4}-\d{2}-\d{2})/i);
  return m ? m[1] : null;
}

/**
 * Classify the domain-maturity posture, or null when no confident call applies.
 * Reads the freshest whois_record row in the evidence; never mutates it and
 * never touches the score. Domains only — whois_record is a domain concept.
 */
export function computeEntityLegitimacy(
  activeEvidence: Evidence[],
  indicatorType: IndicatorType,
  asOf: Date
): EntityLegitimacy | null {
  if (indicatorType !== "domain") return null;

  // Take the newest whois_record we have (registration is stable, but prefer the
  // freshest observation on principle).
  let registeredDay: string | null = null;
  let observedMs = -Infinity;
  for (const ev of activeEvidence) {
    if (ev.claimType !== "whois_record") continue;
    const day = parseRegisteredDay(ev.claimValue);
    if (!day) continue;
    const obs = new Date(ev.observedAt).getTime();
    if (obs > observedMs) {
      observedMs = obs;
      registeredDay = day;
    }
  }
  if (registeredDay === null) return null;

  const registeredMs = Date.parse(`${registeredDay}T00:00:00.000Z`);
  if (Number.isNaN(registeredMs)) return null;

  const domainAgeDays = Math.max(0, Math.floor((asOf.getTime() - registeredMs) / DAY_MS));
  const registeredAt = isoDay(new Date(registeredMs).toISOString());

  if (domainAgeDays >= ESTABLISHED_MIN_DAYS) {
    const years = Math.floor(domainAgeDays / 365);
    const tenure =
      years >= 1 ? `${years} year${years === 1 ? "" : "s"} on record` : `${domainAgeDays} days on record`;
    return {
      class: "established",
      headline: "Established domain",
      drivers: [
        `registered ${registeredAt} — ${tenure}`,
        "attacker-owned infrastructure is typically freshly registered, not long-established",
      ],
      registeredAt,
      domainAgeDays,
    };
  }

  if (domainAgeDays <= RECENT_MAX_DAYS) {
    return {
      class: "recently_registered",
      headline: "Recently registered domain",
      drivers: [
        `registered ${registeredAt} — only ${domainAgeDays} day${domainAgeDays === 1 ? "" : "s"} old`,
        "freshly-registered domains are a common phishing / malware staging tell",
      ],
      registeredAt,
      domainAgeDays,
    };
  }

  // Ambiguous middle band (31..364 days) — no confident legitimacy call.
  return null;
}
