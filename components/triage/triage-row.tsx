"use client";
import { useState } from "react";
import Link from "next/link";
import { useStore, useSourcesMap, useEvidenceFor } from "@/lib/store";
import type { Indicator, IntelligenceRequirement, Verdict } from "@/lib/types";
import { computeVerdict } from "@/lib/scoring";
import { computeRelevance } from "@/lib/relevance";
import { buildIndicatorDecisionRecord } from "@/lib/indicator-decision-record";
import { evaluateRule } from "@/lib/ir-match";
import { Badge } from "@/components/ui/badge";
import { ScoreChip } from "@/components/design-system";
import { DecisionBadge } from "@/components/decision/decision-badge";
import { verdictChipProps } from "@/lib/scoring";
import { MassScannerBadge } from "@/components/badges/mass-scanner-badge";
import { PartnerObservationBadge } from "@/components/consortium/partner-observation-badge";
import {
  observationForUserWorkspace,
  partnerBreadthScore,
  canViewPartnerRollup,
  getParticipantWorkspaces,
  rollupPartnerObservations,
} from "@/lib/consortium-hub";
import { dashboardCardClass } from "@/components/dashboard/dashboard-card";
import { cn, relativeTime } from "@/lib/utils";
import { ChevronDown, FlaskConical, TerminalSquare } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

// §2.7 — default row carries the minimum signal needed to triage:
//   relevance · value · verdict · activity · age · IR match · internal-obs / scanner badge.
// Everything else (type, evidence/source counts, relevance breakdown,
// threat groups) is one click away.
export function TriageRow({ indicator }: { indicator: Indicator }) {
  const evidence = useEvidenceFor(indicator.id);
  const sources = useSourcesMap();
  const irs = useStore((s) => s.intelligenceRequirements);
  const groups = useStore((s) => s.threatGroups);
  const features = useStore((s) => s.tenantFeatures);
  const workspaces = useStore((s) => s.workspaces);
  const integrations = useStore((s) => s.integrations);
  const workspaceObservations = useStore((s) => s.workspaceObservations);
  const tenantAssets = useStore((s) => s.tenantAssets);
  const user = useStore((s) => s.users.find((u) => u.id === s.currentUserId)!);
  const [expanded, setExpanded] = useState(false);

  const participantWorkspaces = getParticipantWorkspaces({
    workspaces,
    workspaceObservations,
    integrations,
  });
  const integrationWorkspaceIds = integrations
    .map((i) => i.workspaceId)
    .filter((id): id is string => Boolean(id));

  const verdict: Verdict = computeVerdict(indicator, evidence, sources);
  const irMatches = computeIRMatches(indicator, irs, groups);
  const hubRollup = canViewPartnerRollup(user, features)
    ? rollupPartnerObservations(
        indicator,
        workspaceObservations,
        participantWorkspaces,
        { integrationWorkspaceIds }
      )
    : null;
  const localObs = observationForUserWorkspace(indicator, workspaceObservations, user.workspaceId);
  const relevance = computeRelevance({
    indicator,
    verdict,
    activeIRs: irs.filter((i) => i.active),
    analyst: user,
    irMatches,
    assetCriticality: indicator.activityClass === "c2" ? 0.9 : 0.5,
    threatGroupFit: indicator.threatGroupIds.length > 0 ? 0.85 : 0.2,
    sourceAgreement: 0.6,
    partnerBreadth: hubRollup ? partnerBreadthScore(hubRollup) : undefined,
  });
  const decision = buildIndicatorDecisionRecord({
    indicator,
    evidence,
    sources,
    tenantAssets,
    irMatchIds: irMatches,
    relevance,
    partnerBreadth: hubRollup ? partnerBreadthScore(hubRollup) : undefined,
  });

  return (
    <div
      className={cn(
        "group relative border transition-colors",
        dashboardCardClass("none"),
        expanded
          ? "border-white/15"
          : "border-white/10 hover:border-white/15 hover:bg-white/[0.02]"
      )}
    >
      <Link href={`/indicators/${indicator.id}`} className="block px-5 py-4 pr-12">
        <div className="flex items-start gap-5">
          {/* Relevance score — the primary sorting signal.
             The accompanying progress bar was visually redundant with the
             number — same data, more pixels. Removed per calm-density rule. */}
          <div className="flex w-16 shrink-0 flex-col items-center">
            <div className="text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">Rel</div>
            <div className="mt-1 font-mono text-[26px] leading-none font-semibold tabular-nums text-[#D6D8D8]">
              {(relevance.total * 100).toFixed(0)}
            </div>
          </div>

          {/* Main column — value, one-line context, only the critical chips */}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="ind-value font-semibold text-[#D6D8D8]">{indicator.value}</span>
              {indicator.state !== "published" && (
                <Badge variant="secondary" className="text-[12px] uppercase tracking-widest">
                  {indicator.state}
                </Badge>
              )}
              {/* These two signals are load-bearing for §2.7 / §4.6 — never hide */}
              {indicator.isMassScanner && <MassScannerBadge />}
              {indicator.internalObservation && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    {/* The platform's single strongest signal. Outline pill in
                       the shared chip vocabulary, but prefixed with a cyan dot
                       so it visually pops as the indicator that anchors the
                       relevance ranking. Brand cyan is otherwise reserved for
                       the particle globe; this is its single in-app appearance. */}
                    <span
                      className="inline-flex items-center gap-1.5 rounded border border-[hsl(var(--brand-cyan))]/40 bg-[hsl(var(--brand-cyan))]/10 px-1.5 py-0.5 text-[12px] uppercase tracking-widest text-[#D6D8D8]"
                    >
                      <span className="inline-block h-1.5 w-1.5 rounded-full bg-[hsl(var(--brand-cyan))] shadow-[0_0_6px_hsl(var(--brand-cyan)/0.6)]" />
                      Internal obs · {indicator.internalObservationCount ?? "—"}
                    </span>
                  </TooltipTrigger>
                  <TooltipContent>
                    Strongest single relevance signal (§2.7). Internal sightings near-veto noise classification (§4.6).
                  </TooltipContent>
                </Tooltip>
              )}
              {hubRollup && <PartnerObservationBadge rollup={hubRollup} />}
              {localObs?.observed && user.workspaceId && (
                <span className="inline-flex items-center rounded border border-white/15 px-1.5 py-0.5 text-[11px] uppercase tracking-widest text-[#D6D8D8]/75">
                  Your network · {localObs.encounterCount}
                </span>
              )}
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[14px] text-[#D6D8D8]/70">
              <span className="capitalize text-[#D6D8D8]/80">
                {indicator.activityClass.replace(/_/g, " ")}
              </span>
              <span className="text-[#D6D8D8]/55">·</span>
              <span>{relativeTime(indicator.createdAt)}</span>
              {irMatches.length > 0 && (
                <>
                  <span className="text-[#D6D8D8]/55">·</span>
                  <span className="inline-flex items-center gap-1 rounded border border-white/15 bg-white/[0.04] px-1.5 py-0.5 text-[12px] uppercase tracking-widest text-[#D6D8D8]">
                    IR · {irMatches.length}
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Platform decision — what to do, not just how risky */}
          <div className="hidden sm:flex shrink-0 flex-col items-end gap-2">
            <DecisionBadge
              action={decision.recommendation.action}
              confidencePct={decision.recommendation.confidencePct}
            />
            <ScoreChip {...verdictChipProps(verdict)} variant="compact" />
          </div>
        </div>
      </Link>

      {/* Expand toggle — separate from Link so clicking it doesn't navigate */}
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        aria-label={expanded ? "Hide details" : "Show details"}
        className="absolute right-3 top-3 flex h-7 w-7 items-center justify-center rounded-md border border-white/[0.08] bg-transparent text-[#D6D8D8]/70 transition-colors hover:border-white/15 hover:text-[#D6D8D8]"
      >
        <ChevronDown
          className={`h-3.5 w-3.5 transition-transform ${expanded ? "rotate-180" : ""}`}
        />
      </button>

      {/* Expanded detail — everything that used to live on the primary row */}
      {expanded && (
        <div className="border-t border-white/10 px-5 py-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-x-6 gap-y-4 text-[14px]">
            {/* Identity */}
            <div>
              <div className="text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">Identity</div>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                <Badge variant="outline" className="text-[12px] uppercase tracking-widest">
                  {indicator.type}
                </Badge>
              </div>
              {indicator.threatGroupIds.length > 0 && (
                <div className="mt-2 text-[#D6D8D8]/80">
                  {indicator.threatGroupIds.map((g) => groups.find((x) => x.id === g)?.canonicalName).join(", ")}
                </div>
              )}
              {indicator.tags.length > 0 && (
                <div className="mt-1 text-[#D6D8D8]/70">{indicator.tags.join(" · ")}</div>
              )}
            </div>

            {/* Evidence shape */}
            <div>
              <div className="text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
                Evidence shape
              </div>
              <dl className="mt-1.5 space-y-1 text-[#D6D8D8]/70">
                <div className="flex items-center gap-1.5">
                  <FlaskConical className="h-3 w-3" />
                  <dt className="text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">Records</dt>
                  <dd className="font-mono tabular-nums text-[#D6D8D8]">{evidence.length}</dd>
                </div>
                <div className="flex items-center gap-1.5">
                  <TerminalSquare className="h-3 w-3" />
                  <dt className="text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">Sources</dt>
                  <dd className="font-mono tabular-nums text-[#D6D8D8]">
                    {new Set(evidence.map((e) => e.sourceId)).size}
                  </dd>
                </div>
              </dl>
            </div>

            {/* Relevance breakdown */}
            <div>
              <div className="text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
                Why ranked here
              </div>
              <ul className="mt-1.5 space-y-1 font-mono text-[13px] tabular-nums text-[#D6D8D8]/70">
                <li>internal_observation <span className="text-[#D6D8D8]">{(relevance.internalObservation * 100).toFixed(0)}</span></li>
                <li>ir_alignment <span className="text-[#D6D8D8]">{(relevance.irAlignment * 100).toFixed(0)}</span></li>
                <li>activity_character <span className="text-[#D6D8D8]">{(relevance.activityCharacter * 100).toFixed(0)}</span></li>
                <li>recency <span className="text-[#D6D8D8]">{(relevance.recency * 100).toFixed(0)}</span></li>
                <li>source_agreement <span className="text-[#D6D8D8]">{(relevance.sourceAgreement * 100).toFixed(0)}</span></li>
              </ul>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Resolve an indicator to the IRs it matches.
 *
 * Each IR carries a declarative `matchRule` (data-driven, editable per
 * company). For IRs that have one, the engine in lib/ir-match evaluates the
 * rule against the indicator. IRs without a rule fall through to the legacy
 * hardcoded heuristic that was authored before this migration — we keep that
 * fallback so any seeded IR that hasn't been rule-migrated yet still resolves
 * matches, rather than silently going dark.
 *
 * `_groups` is unused now but kept in the signature so call-sites (live-view,
 * patterns-view, indicator-detail-panel, etc.) don't churn during migration.
 */
export function computeIRMatches(
  indicator: Indicator,
  irs: IntelligenceRequirement[],
  _groups: { id: string; canonicalName: string }[]
): string[] {
  const matches: string[] = [];
  for (const ir of irs.filter((i) => i.active)) {
    if (ir.matchRule) {
      if (evaluateRule(ir.matchRule, indicator)) matches.push(ir.id);
      continue;
    }
    // Legacy heuristic — only fires for IRs that haven't been rule-migrated.
    // Currently no seeded IRs hit this path; kept until every IR ships a rule.
    if (ir.id === "ir_apt_targeting_us") {
      if (indicator.threatGroupIds.some((g) => ["tg_apt29", "tg_volt"].includes(g))) {
        matches.push(ir.id);
      }
    }
    if (ir.id === "ir_ransomware_initial_access") {
      if (
        ["malware_distribution", "phishing_infrastructure", "credential_harvesting", "exploit_kit"].includes(
          indicator.activityClass
        ) || indicator.threatGroupIds.some((g) => ["tg_ta505", "tg_fin7"].includes(g))
      ) {
        matches.push(ir.id);
      }
    }
  }
  return matches;
}
