/**
 * Detects when a Lookup message is an attempt to look up an indicator whose
 * syntax is invalid, so the agent can say so directly instead of running a
 * fruitless web search on a value that can never enrich (e.g. "999.999.999.999",
 * where every octet is out of range). Kept deliberately narrow: it only fires
 * when the message is essentially *just* the bad value (optionally with a lookup
 * verb), so a passing mention inside a real research question is never hijacked.
 */

// Four dot-separated numeric groups — the shape of an IPv4 attempt, valid or not.
const IPV4_SHAPED = /\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b/;
// Octet-validated IPv4 (each group 0–255).
const IPV4_VALID = /\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b/;

// Filler that can surround a bare lookup attempt without changing that it *is*
// one — "look up 999.999.999.999", "can you check this ip 999.999.999.999?".
const LOOKUP_FILLER =
  /\b(look\s?up|reopen|research|investigate|check|scan|enrich|enrichment|analy[sz]e|please|the|this|that|a|an|ip|address|value|indicator|for me|can you|could you|would you|pull up|run)\b/g;

/**
 * Returns a short "that's not a valid indicator" message when the message is a
 * lookup attempt on a syntactically-invalid indicator, else `null`.
 */
export function describeInvalidIndicatorAttempt(question: string): string | null {
  const match = question.match(IPV4_SHAPED);
  if (!match || IPV4_VALID.test(match[0])) return null;

  // Only a *lookup attempt* — strip the value + lookup filler and require nothing
  // meaningful to remain. "is 999.999.999.999 related to this?" keeps "is …
  // related" → not an attempt, so association/research still runs.
  const residue = question
    .toLowerCase()
    .replace(match[0], " ")
    .replace(LOOKUP_FILLER, " ")
    .replace(/[^a-z0-9]+/g, "");
  if (residue.length > 0) return null;

  return (
    `**${match[0]}** isn't a valid IPv4 address — each of the four octets has to be between 0 and 255. ` +
    "Double-check the value, or paste a valid IP, domain, URL, or file hash to look up."
  );
}
