// Threat actor curation helpers — normalize alias lists for canonical records.

export function normalizeThreatGroupAliases(aliases: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const alias of aliases) {
    const trimmed = alias.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(trimmed);
  }
  return out;
}

export function parseThreatGroupAliasInput(raw: string): string[] {
  return normalizeThreatGroupAliases(
    raw
      .split(/[\n,]/)
      .map((part) => part.trim())
      .filter(Boolean)
  );
}

export function formatThreatGroupAliasesForInput(aliases: string[]): string {
  return aliases.join("\n");
}
