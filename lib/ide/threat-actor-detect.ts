/**
 * Pure, client-safe heuristic: is a search-bar value a candidate threat-actor
 * search? Like malware families, actor names are freeform, so the client only
 * *nominates* a candidate — the server confirms it against the MITRE group index
 * (and local curation).
 *
 * We nominate on the unambiguous, structural actor-id shapes analysts actually
 * type — MITRE G-codes and the common designator families (APT##, UNC####,
 * FIN#, TA###, and named clusters like "Cozy Bear"). These are naming
 * conventions, not a hand-kept roster: a purely-named actor with no designator
 * (e.g. "Sandworm") is left to resolve via the malware→actor server fallback,
 * so this heuristic never has to be an exhaustive list.
 */

/** Designator patterns that are unambiguously threat-actor identifiers. */
const ACTOR_ID_PATTERNS: RegExp[] = [
  /^G\d{4}$/i, // MITRE group code, e.g. G0016
  /^APT[-\s]?\d{1,3}$/i, // APT29, APT-29, APT 41
  /^UNC\d{2,5}$/i, // UNC2452
  /^FIN\d{1,3}$/i, // FIN7
  /^TA\d{2,5}$/i, // TA505
];

export function isThreatActorQueryCandidate(value: string): boolean {
  const t = value.trim();
  if (!t) return false;
  if (/^(\d{1,3}\.){3}\d{1,3}$/.test(t)) return false; // IPv4
  if (/^[a-f0-9]{32}$/i.test(t) || /^[a-f0-9]{64}$/i.test(t)) return false; // md5 / sha256
  if (/^https?:\/\//i.test(t)) return false; // URL
  if (/^CVE-\d{4}-\d{4,}$/i.test(t)) return false; // CVE
  if (t.includes(".")) return false; // domains never match an actor designator
  return ACTOR_ID_PATTERNS.some((re) => re.test(t));
}
