// Display-only curation for the Lookup tags rail.
//
// Vendor tag hints — dominated by AlienVault OTX community pulse tags — arrive
// noisy and unranked: a mix of real family/behaviour signal ("asyncrat",
// "phishing", "c2") and content-free generic words ("malware", "threat",
// "2023"). Per the "narrow, don't dump" bar, the rail should read as signal.
//
// This curates at the DISPLAY boundary only: it dedupes case-insensitively,
// drops generic noise + bare numeric tags, and caps the rail. It never mutates
// claim `hints.tags` — MITRE activity inference and scoring read the raw tags
// upstream, so curation here cannot shift a verdict.

/** Generic, non-indicator-specific tags that add no analyst signal on the rail. */
const GENERIC_NOISE_TAGS: ReadonlySet<string> = new Set([
  "malware",
  "malicious",
  "ioc",
  "iocs",
  "threat",
  "threats",
  "threatintel",
  "threatintelligence",
  "cyber",
  "cybersecurity",
  "security",
  "infosec",
  "hacking",
  "attack",
  "suspicious",
  "abuse",
  "blocklist",
  "blacklist",
  "general",
]);

export function curateLookupTags(tags: string[], limit = 12): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of tags) {
    const value = raw.trim();
    if (!value) continue;
    const key = value.toLowerCase();
    if (seen.has(key)) continue;
    if (GENERIC_NOISE_TAGS.has(key)) continue;
    // Bare years / numeric ids ("2023", "12345") — never pivotable signal.
    if (/^\d{1,5}$/.test(key)) continue;
    seen.add(key);
    out.push(value);
    if (out.length >= limit) break;
  }
  return out;
}
