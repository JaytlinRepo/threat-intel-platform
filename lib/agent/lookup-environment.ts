/**
 * Tenant environment awareness for the Lookup / enterprise-lookup agent.
 *
 * When the analyst mentions an IOC that already exists in *their own tenant*
 * (indicator inventory), the agent should recognize it and lead with the
 * environment context — verdict state, activity, attribution, and (strongest
 * of all) whether it's been observed in the tenant's own telemetry — instead
 * of the generic "no active session, search for an IOC" fallback.
 *
 * Deterministic and pure — no network, no DB — so it's reliable on the Lookup
 * surface where the LLM research loop doesn't run (dev / no Azure keys).
 */

import type { Indicator, ThreatGroup } from "@/lib/types";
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
      | "internalBypassed"
      | "threatGroupIds"
      | "tags"
    >
  >;

export type EnvironmentThreatGroup = Pick<ThreatGroup, "id" | "canonicalName" | "aliases">;

export interface TenantEnvironment {
  indicators: EnvironmentIndicator[];
  threatGroups?: EnvironmentThreatGroup[];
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

/**
 * Environment-aware reply for an in-tenant indicator. Leads with the fact that
 * it's tracked here, surfaces the strongest signals (internal observation >
 * attribution > activity), and offers the next move.
 */
export function buildTenantEnvironmentReply(
  indicator: EnvironmentIndicator,
  groups?: EnvironmentThreatGroup[]
): string {
  const names = attributionNames(indicator, groups);
  const attribution = names.length ? `, attributed to **${names.join(", ")}**` : "";
  const stateNote = indicator.state ? ` (**${indicator.state}**)` : "";

  const lead = indicator.internalObservation
    ? `**${indicator.value}** is in your environment — a tracked **${indicator.type}** indicator${stateNote}${attribution}. It's been **observed in your own telemetry**, the strongest signal you have: an internal sighting outweighs vendor-only reputation.`
    : `**${indicator.value}** is in your environment — a tracked **${indicator.type}** indicator${stateNote}${attribution}. No internal sighting yet; the verdict rests on external context.`;

  const facts: string[] = [];
  if (indicator.state) facts.push(`- Verdict state: ${indicator.state}`);
  if (indicator.activityClass) facts.push(`- Activity: ${activityLabel(indicator.activityClass)}`);
  if (names.length) facts.push(`- Attribution: ${names.join(", ")}`);
  if (indicator.internalObservation) {
    facts.push(
      `- Internal: observed in your environment${
        indicator.internalBypassed ? " · bypassed a control" : ""
      }`
    );
  }
  if (indicator.tags?.length) {
    facts.push(`- Tags: ${indicator.tags.slice(0, 4).join(", ")}`);
  }

  return `${lead}\n\n${facts.join(
    "\n"
  )}\n\nOpen the indicator for the full verdict and evidence trail, or start a lookup to re-enrich it from external vendors.`;
}
