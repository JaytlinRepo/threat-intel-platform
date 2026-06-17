import type { Evidence, Source, User } from "./types";

/** On-demand vendor lookup — not a tenant-curated source contribution. */
export function isEnrichmentEvidence(evidence: Evidence): boolean {
  return evidence.chainOfCustody.some((entry) => entry.action === "enriched");
}

/** Vendor API adapters (GreyNoise, VT, sandbox) — enrichment, not org sources. */
export function isEnrichmentSource(source: Source): boolean {
  return source.category === "vendor";
}

/** Evidence claims that count as a source contribution on the Sources page. */
export function isSourceContributionEvidence(evidence: Evidence): boolean {
  return evidence.subjectKind === "indicator" && !isEnrichmentEvidence(evidence);
}

/** Sources with at least one non-enrichment evidence claim in the tenant. */
export function sourcesWithContributions(sources: Source[], evidence: Evidence[]): Source[] {
  const claimCounts = new Map<string, number>();
  for (const row of evidence) {
    if (!isSourceContributionEvidence(row)) continue;
    claimCounts.set(row.sourceId, (claimCounts.get(row.sourceId) ?? 0) + 1);
  }

  return sources
    .filter((source) => !isEnrichmentSource(source) && (claimCounts.get(source.id) ?? 0) > 0)
    .sort((a, b) => b.reliability - a.reliability);
}

/** Indicators this source contributed to (excluding enrichment-only claims). */
export function indicatorsContributedBySource(
  sourceId: string,
  evidence: Evidence[]
): Set<string> {
  const ids = new Set<string>();
  for (const row of evidence) {
    if (!isSourceContributionEvidence(row)) continue;
    if (row.sourceId !== sourceId) continue;
    ids.add(row.subjectId);
  }
  return ids;
}

/** Human analyst source rows tied to a user id, when configured in the tenant. */
export function analystSourceForUser(
  userId: string,
  sources: Source[]
): Source | undefined {
  const slug = userId.replace(/^u_/, "");
  return sources.find(
    (s) =>
      s.category === "human" &&
      (s.id === `src_analyst_${slug}` || s.independentDimension === `human_analyst_${slug}`)
  );
}

/** Sources where the given user authored at least one contribution claim. */
export function sourcesContributedByUser(
  userId: string,
  sources: Source[],
  evidence: Evidence[],
  users: User[]
): Source[] {
  const user = users.find((u) => u.id === userId);
  if (!user) return [];

  const analystSource = analystSourceForUser(userId, sources);
  const contributedIds = new Set<string>();

  for (const row of evidence) {
    if (!isSourceContributionEvidence(row)) continue;
    const authored =
      row.chainOfCustody.some((entry) => entry.by === userId) ||
      (analystSource != null && row.sourceId === analystSource.id);
    if (authored) contributedIds.add(row.sourceId);
  }

  return sources
    .filter((s) => contributedIds.has(s.id))
    .sort((a, b) => b.reliability - a.reliability);
}
