/**
 * Actor-based brief resolution for a lookup, shared by the web server action
 * (ideEnsureBriefAction, which resolves the actor from the request session) and
 * the MCP report tool (which already holds a resolved OAuth/token actor). Keeping
 * this in a plain module — not a "use server" file — lets both callers reuse the
 * exact same cache-first + Azure-synthesis path so a lookup driven from Claude via
 * MCP produces the identical brief a user sees inside the app.
 */
import type { EnrichmentResult } from "@/lib/enrichment/types";
import type { GenerateIndicatorBriefResponse } from "@/lib/indicator-brief-generate";
import type { InfrastructurePivot } from "@/lib/indicator-brief-agent-tools";
import { buildDeterministicAgentBrief } from "@/lib/indicator-brief-deterministic";
import { runBriefGeneration } from "@/lib/ai/brief-service";
import { isAzureOpenAiConfigured } from "@/lib/server/azure-openai";
import { shouldReuseCachedBrief } from "@/lib/indicator-brief-cache-policy";
import {
  getIdeBriefCache,
  upsertIdeBriefCache,
} from "@/lib/persistence/repositories/ide-brief-cache";
import type { LookupActor } from "./lookup-ops";
import { getLookupSession, updateLookupSession } from "./lookup-repository";
import { runLookupEnrichment } from "./lookup-ops";
import { buildLookupIntel } from "./intel";
import { buildIdeBriefToolContext } from "./brief-context";
import {
  buildInfrastructurePivot,
  infrastructurePivotBullets,
  shouldPivotForThinSubject,
} from "./brief-infrastructure-pivot";
import { buildLookupRecommendation, buildLookupVerdict } from "./verdict";
import { briefMatchesEnrichment, enrichmentBriefFingerprint } from "./brief-snapshot";
import { formatVerdictGlanceWhyFromEvidence } from "@/lib/verdict-glance";
import {
  buildIndicatorResponseGuidance,
  responseGuidanceToLines,
} from "@/lib/lookup/indicator-response-guidance";

/** Soft cap on the infrastructure pivot so it never blocks the brief. On a
 *  cache miss the peer enrichment keeps running server-side (warming the cache
 *  for next open) but the brief proceeds without it. */
const PIVOT_SOFT_TIMEOUT_MS = 5000;

/**
 * Resolve the one-hop infrastructure pivot for a thin, single-source subject.
 * Cache-first and unbilled (the brief is already part of a metered lookup), and
 * best-effort: any failure or timeout returns null so the brief falls back to
 * today's behavior.
 */
async function resolveInfrastructurePivot(
  tenantId: string,
  enrichment: EnrichmentResult | null | undefined
): Promise<InfrastructurePivot | null> {
  if (!enrichment || !shouldPivotForThinSubject(enrichment)) return null;
  const work = buildInfrastructurePivot(enrichment, {
    enrichPeer: (type, value) => runLookupEnrichment(tenantId, type, value),
  }).catch(() => null);
  const timeout = new Promise<null>((resolve) =>
    setTimeout(() => resolve(null), PIVOT_SOFT_TIMEOUT_MS)
  );
  return Promise.race([work, timeout]);
}

/**
 * Idempotent brief resolution for a lookup, keyed on a resolved actor rather than
 * the web request session. Cache-first: reuses the per-session brief, then the
 * shared cross-tenant IDE brief cache (public vendor synthesis), then calls Azure
 * for a fresh synthesis when configured.
 */
export async function ensureLookupBrief(
  actor: LookupActor,
  sessionId: string
): Promise<GenerateIndicatorBriefResponse> {
  const { tenantId, userId } = actor;
  const record = await getLookupSession(tenantId, userId, sessionId);
  if (!record?.enrichment) throw new Error("Lookup session not found");

  // Single-source-of-truth gate: a cached brief may only be reused when it was
  // synthesized from the SAME enrichment snapshot the verdict now scores. Keyed
  // on facts, not the indicator value — so a brief written from a richer snapshot
  // can't render next to a verdict scored from a thinner one (see brief-snapshot).
  const fingerprint = enrichmentBriefFingerprint(record.enrichment);

  if (
    record.brief &&
    shouldReuseCachedBrief(record.brief.source, record.brief.stepsSource, isAzureOpenAiConfigured()) &&
    briefMatchesEnrichment(record.brief.enrichmentFingerprint, record.enrichment)
  ) {
    return record.brief;
  }

  const cached = await getIdeBriefCache(record.indicatorType, record.normalizedValue);
  if (
    cached &&
    shouldReuseCachedBrief(cached.source, cached.stepsSource, isAzureOpenAiConfigured()) &&
    briefMatchesEnrichment(cached.enrichmentFingerprint, record.enrichment)
  ) {
    await updateLookupSession({ tenantId, sessionId, userId, brief: cached });
    return cached;
  }

  // Reuse the same profile builder the UI uses (with VT/AbuseIPDB contexts), so
  // the brief is synthesized from identical facts rather than a thinner profile.
  const { intelProfile } = buildLookupIntel(record);
  if (!intelProfile) throw new Error("Lookup session not found");

  // When the subject is thin (VirusTotal alone), walk one hop out to its
  // resolving IPs so the brief can pull the real infrastructure story together
  // instead of stopping at "N/91, high". Best-effort and soft-timed out.
  const infrastructurePivot = await resolveInfrastructurePivot(
    tenantId,
    intelProfile.enrichmentResult
  );

  // Response guidance — the "what this means for you / what to do" layer, composed
  // read-only from the freshly-scored verdict + enrichment. Score-neutral; folded
  // into the deterministic bullets AND handed to the LLM synthesis tool context so
  // both brief paths (and the MCP report that shares this function) carry the depth.
  const verdictBundle = buildLookupVerdict(record);
  const guidanceLines = verdictBundle
    ? responseGuidanceToLines(
        buildIndicatorResponseGuidance({
          verdict: verdictBundle.verdict,
          enrichment: record.enrichment,
          indicatorType: record.indicatorType,
          indicatorValue: record.normalizedValue,
          glanceWhy: formatVerdictGlanceWhyFromEvidence(
            verdictBundle.verdict,
            Object.fromEntries(verdictBundle.sources.map((s) => [s.id, s])),
            verdictBundle.evidence
          ),
          analystOutcome: record.analystOutcome,
        })
      )
    : [];

  const deterministicBrief = buildDeterministicAgentBrief(intelProfile);
  const deterministic: GenerateIndicatorBriefResponse = {
    brief:
      infrastructurePivot || guidanceLines.length > 0
        ? {
            ...deterministicBrief,
            bullets: [
              ...deterministicBrief.bullets,
              ...(infrastructurePivot ? infrastructurePivotBullets(infrastructurePivot) : []),
              ...guidanceLines,
            ],
          }
        : deterministicBrief,
    suggestedSteps: [],
    thinkingTrace: "",
    source: "deterministic",
    stepsSource: "deterministic",
    configured: false,
    enrichmentFingerprint: fingerprint,
  };

  // Briefs are an automatic part of a lookup (already metered), so they aren't
  // separately gated or charged. Upgrade to the LLM synthesis when Azure is
  // configured; the successful result is stored on the session and shared cache.
  if (isAzureOpenAiConfigured()) {
    const toolContext = buildIdeBriefToolContext({
      sessionId,
      indicatorType: record.indicatorType,
      indicatorValue: record.normalizedValue,
      activityClass: record.inferredActivityClass ?? "unknown",
      intelProfile,
      recommendation: buildLookupRecommendation(record),
      infrastructurePivot,
      responseGuidance: guidanceLines,
    });
    const generated = await runBriefGeneration(toolContext, []).catch(
      (error: unknown) => {
        console.error("[ide] brief synthesis failed, using deterministic fallback:", error);
        return null;
      }
    );
    if (generated) {
      // Pin the synthesis to the snapshot it was written from so a later reopen
      // reuses it only while the facts hold (see the fingerprint gate above).
      const stamped: GenerateIndicatorBriefResponse = {
        ...generated,
        enrichmentFingerprint: fingerprint,
      };
      // Persist every synthesis result (azure or deterministic) so revisiting the
      // lookup loads the brief without re-running the client hook race.
      await updateLookupSession({ tenantId, sessionId, userId, brief: stamped });
      if (stamped.source === "azure") {
        await upsertIdeBriefCache({
          indicatorType: record.indicatorType,
          indicatorValue: record.normalizedValue,
          result: stamped,
          lastFetchedByTenantId: tenantId,
        });
      }
      return stamped;
    }
  }

  await updateLookupSession({ tenantId, sessionId, userId, brief: deterministic });
  return deterministic;
}
