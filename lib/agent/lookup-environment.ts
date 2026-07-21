/**
 * Tenant environment awareness for the Lookup / enterprise-lookup agent.
 *
 * When the analyst mentions an IOC that already exists in *their own tenant*
 * (indicator inventory), the agent should recognize it and lead with the
 * environment context — computed score (full scope when tenant threat is
 * present), activity, attribution, dispositions, and whether it's been
 * observed in the tenant's own telemetry — instead of the generic "no active
 * session, search for an IOC" fallback.
 *
 * Deterministic and pure — no network, no DB — so it's reliable on the Lookup
 * surface where the LLM research loop doesn't run (dev / no Azure keys).
 *
 * Standalone Lookup (`analyst_ide`) never receives a TenantEnvironment.
 */

import { computeIndicatorVerdict } from "@/lib/indicator-verdict";
import { computeIndicatorEnvironmentSeen } from "@/lib/indicator-observations";
import { SCORE_MAX, bucketFromScore } from "@/lib/scoring";
import type { Disposition, Evidence, Indicator, Source, ThreatGroup } from "@/lib/types";
import { resolveIndicatorFromText } from "./indicator-resolve";

/** The indicator fields this responder reads. The agent provider passes full
 *  store indicators at runtime, so the optional fields are always populated in
 *  practice; they're optional here so narrow callers (id/type/value) still
 *  typecheck, and the reply builder degrades gracefully when one is missing. */
export type EnvironmentIndicator = Pick<Indicator, "id" | "type" | "value"> &
  Partial<
    Pick<
      Indicator,
      | "state"
      | "activityClass"
      | "internalObservation"
      | "internalObservationCount"
      | "internalBypassed"
      | "threatGroupIds"
      | "tags"
      | "isMassScanner"
    >
  >;

export type EnvironmentThreatGroup = Pick<ThreatGroup, "id" | "canonicalName" | "aliases">;

export interface TenantEnvironment {
  indicators: EnvironmentIndicator[];
  threatGroups?: EnvironmentThreatGroup[];
  /** When present, the reply can compute the enterprise score (full vs external). */
  evidence?: Evidence[];
  sources?: Record<string, Source>;
  dispositions?: Disposition[];
}

export interface TenantEnvironmentReplyOptions {
  evidence?: Evidence[];
  sources?: Record<string, Source>;
  dispositions?: Disposition[];
}

/** Resolve an IOC mentioned in the question against the tenant's own inventory.
 *  Returns the full tenant indicator when the mentioned IOC is one we track,
 *  otherwise null (the IOC is unknown to this tenant, or none was mentioned). */
export function matchTenantEnvironmentIndicator(
  question: string,
  env: TenantEnvironment | null | undefined
): EnvironmentIndicator | null {
  if (!env || env.indicators.length === 0) return null;
  const hit = resolveIndicatorFromText(question, env.indicators);
  if (!hit) return null;
  // resolveIndicatorFromText returns a narrowed shape; recover the full record.
  return env.indicators.find((i) => i.id === hit.id) ?? null;
}

function activityLabel(activityClass: string): string {
  return activityClass.replace(/_/g, " ");
}

function attributionNames(
  indicator: EnvironmentIndicator,
  groups: EnvironmentThreatGroup[] | undefined
): string[] {
  if (!indicator.threatGroupIds?.length || !groups?.length) return [];
  return indicator.threatGroupIds
    .map((id) => groups.find((g) => g.id === id)?.canonicalName)
    .filter((name): name is string => Boolean(name));
}

function latestDispositionFor(
  indicatorId: string,
  dispositions: Disposition[] | undefined
): Disposition | null {
  if (!dispositions?.length) return null;
  const rows = dispositions
    .filter((row) => row.indicatorId === indicatorId)
    .sort((a, b) => {
      const aStamp = Date.parse(a.lastEncounterAt ?? a.deployedAt) || 0;
      const bStamp = Date.parse(b.lastEncounterAt ?? b.deployedAt) || 0;
      return bStamp - aStamp;
    });
  return rows[0] ?? null;
}

/**
 * Environment-aware reply for an in-tenant indicator. Leads with the fact that
 * it's tracked here, surfaces the strongest signals (internal observation >
 * computed score > disposition > attribution > activity), and offers the next move.
 */
export function buildTenantEnvironmentReply(
  indicator: EnvironmentIndicator,
  groups?: EnvironmentThreatGroup[],
  options?: TenantEnvironmentReplyOptions
): string {
  const names = attributionNames(indicator, groups);
  const attribution = names.length ? `, attributed to **${names.join(", ")}**` : "";
  const stateNote = indicator.state ? ` (**${indicator.state}**)` : "";

  const evidence = options?.evidence ?? [];
  const sources = options?.sources ?? {};
  const indicatorEvidence = evidence.filter(
    (ev) => ev.subjectKind === "indicator" && ev.subjectId === indicator.id
  );

  let scoreLine: string | null = null;
  let environmentSeenLine: string | null = null;
  if (options?.sources && Object.keys(options.sources).length > 0) {
    // Full Indicator fields aren't required for scoring when optional flags are
    // missing — computeIndicatorVerdict only reads what the scorer needs. Cast
    // through the store shape the enterprise path already uses.
    const forScoring = indicator as Indicator;
    const verdict = computeIndicatorVerdict(forScoring, indicatorEvidence, sources);
    const bucket = bucketFromScore(verdict.score);
    const scopeNote = indicator.internalObservation
      ? "includes tenant environment signal"
      : "external enrichment only — no tenant threat signal yet";
    scoreLine = `Computed score **${Math.round(verdict.score)} / ${SCORE_MAX}** (${bucket}; ${scopeNote}).`;

    const seen = computeIndicatorEnvironmentSeen({
      indicatorId: indicator.id,
      indicator: {
        type: indicator.type,
        value: indicator.value,
        internalObservation: indicator.internalObservation ?? false,
      },
      evidence: indicatorEvidence,
      sources,
    });
    if (seen.inEnvironment) {
      const window =
        seen.firstSeenAt && seen.lastSeenAt
          ? ` (first ${seen.firstSeenAt.slice(0, 10)}, last ${seen.lastSeenAt.slice(0, 10)})`
          : "";
      environmentSeenLine = `Environment presence: **seen in your detection stack**${window}.`;
    }
  }

  const lead = indicator.internalObservation
    ? `**${indicator.value}** is in your environment — a tracked **${indicator.type}** indicator${stateNote}${attribution}. It's been **observed in your own telemetry**, the strongest signal you have: an internal sighting outweighs vendor-only reputation.`
    : `**${indicator.value}** is in your environment — a tracked **${indicator.type}** indicator${stateNote}${attribution}. No internal sighting yet; the verdict rests on external context.`;

  const facts: string[] = [];
  if (scoreLine) facts.push(`- ${scoreLine}`);
  if (environmentSeenLine) facts.push(`- ${environmentSeenLine}`);
  if (indicator.state) facts.push(`- Verdict state: ${indicator.state}`);
  if (indicator.activityClass) facts.push(`- Activity: ${activityLabel(indicator.activityClass)}`);
  if (names.length) facts.push(`- Attribution: ${names.join(", ")}`);
  if (indicator.internalObservation) {
    const count = indicator.internalObservationCount ?? 1;
    facts.push(
      `- Internal: observed in your environment (${count} observation${count === 1 ? "" : "s"})${
        indicator.internalBypassed ? " · bypassed a control" : ""
      }`
    );
  }

  const disposition = latestDispositionFor(indicator.id, options?.dispositions);
  if (disposition) {
    const bypass = disposition.bypassCause
      ? `; bypass **${disposition.bypassCause.replace(/_/g, " ")}**`
      : "";
    facts.push(
      `- Latest disposition: **${disposition.outcome.replace(/_/g, " ")}** via ${disposition.controlKind.replace(
        /_/g,
        " "
      )} (${disposition.encounterCount} encounter${
        disposition.encounterCount === 1 ? "" : "s"
      })${bypass}`
    );
  }

  if (indicator.tags?.length) {
    facts.push(`- Tags: ${indicator.tags.slice(0, 4).join(", ")}`);
  }

  return `${lead}\n\n${facts.join(
    "\n"
  )}\n\nOpen the indicator for the full verdict and evidence trail, or start a lookup to re-enrich it from external vendors.`;
}
