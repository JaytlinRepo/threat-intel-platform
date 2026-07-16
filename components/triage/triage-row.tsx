"use client";
import { useState } from "react";
import Link from "next/link";
import { useStore, useSourcesMap, useEvidenceFor } from "@/lib/store";
import type { Indicator, IntelligenceRequirement, Verdict } from "@/lib/types";
import { computeVerdict } from "@/lib/scoring";
import { computeRelevance } from "@/lib/relevance";
import { buildIndicatorDecisionRecord } from "@/lib/indicator-decision-record";
import { evaluateRule, matchingIRs, computeIRMatches } from "@/lib/ir-match";
import { Badge } from "@/components/ui/badge";
import { ScoreChip } from "@/components/design-system";
import { DecisionBadge } from "@/components/decision/decision-badge";
import { verdictChipProps } from "@/lib/scoring";
import { MassScannerBadge } from "@/components/badges/mass-scanner-badge";
import { PartnerObservationBadge } from "@/components/consortium/partner-observation-badge";
import { IndicatorCveDecisionChip } from "@/components/cve/indicator-cve-decision-chip";
import { computeIndicatorCveSignal } from "@/lib/vulnerabilities/cve-indicator-signals";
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

// §2.7 — default row carries the minimum signal needed to triage:
//   relevance · value · verdict · activity · age · IR match / scanner badge.
// Everything else (type, evidence/source counts, relevance breakdown,
// threat groups) is one click away.
export function TriageRow({
  indicator,
  featured = false,
}: {
  indicator: Indicator;
  /** Already surfaced above (act-now inbox / brief) — shown here for the full
   *  list, marked so it doesn't read as a blind repeat. */
  featured?: boolean;
}) {
  const evidence = useEvidenceFor(indicator.id);
  const sources = useSourcesMap();
  const irs = useStore((s) => s.intelligenceRequirements);
  const groups = useStore((s) => s.threatGroups);
  const features = useStore((s) => s.tenantFeatures);
  const workspaces = useStore((s) => s.workspaces);
  const integrations = useStore((s) => s.integrations);
  const workspaceObservations = useStore((s) => s.workspaceObservations);
  const tenantAssets = useStore((s) => s.tenantAssets);
  const indicatorCveLinks = useStore((s) => s.indicatorCveLinks ?? []);
  const vulnerabilities = useStore((s) => s.vulnerabilities);
  const user = useStore((s) => s.users.find((u) => u.id === s.currentUserId)!);
  const [expanded, setExpanded] = useState(false);

  const cveContext = {
    indicatorCveLinks,
    vulnerabilities,
    evidence,
  };

  const participantWorkspaces = getParticipantWorkspaces({
    workspaces,
    workspaceObservations,
    integrations,
  });
  const integrationWorkspaceIds = integrations
    .map((i) => i.workspaceId)
    .filter((id): id is string => Boolean(id));

  const verdict: Verdict = computeVerdict(indicator, evidence, sources, new Date(), {
    cveScoreBonus: computeIndicatorCveSignal({
      indicatorId: indicator.id,
      indicatorCveLinks,
      vulnerabilities,
      evidence,
      tenantAssets,
    })?.scoreBonus,
  });
  const irMatches = computeIRMatches(indicator, irs, groups, cveContext);
  const hubRollup = canViewPartnerRollup(user, features)
    ? rollupPartnerObservations(
        indicator,
        workspaceObservations,
        participantWorkspaces,
        { integrationWorkspaceIds }
      )
    : null;
  const localObs = observationForUserWorkspace(indicator, workspaceObservations, user.workspaceId);
  const cveSignal = computeIndicatorCveSignal({
    indicatorId: indicator.id,
    indicatorCveLinks,
    vulnerabilities,
    evidence,
    tenantAssets,
  });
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
    cveUrgency: cveSignal?.urgency ?? 0,
  });
  const decision = buildIndicatorDecisionRecord({
    indicator,
    evidence,
    sources,
    tenantAssets,
    irMatchIds: irMatches,
    relevance,
    partnerBreadth: hubRollup ? partnerBreadthScore(hubRollup) : undefined,
    indicatorCveLinks,
    vulnerabilities,
  });

  return (
    <div
      className={cn(
        "group relative border transition-colors",
        dashboardCardClass("none"),
        expanded
          ? "border-foreground/15"
          : "border-foreground/10 hover:border-foreground/15 hover:bg-foreground/[0.02]"
      )}
    >
      <Link href={`/indicators/${indicator.id}`} className="block px-5 py-4 pr-12">
        <div className="flex items-start gap-5">
          {/* Relevance score — the primary sorting signal.
             The accompanying progress bar was visually redundant with the
             number — same data, more pixels. Removed per calm-density rule. */}
          <div className="flex w-16 shrink-0 flex-col items-center">
            <div className="text-[12px] uppercase tracking-[0.18em] text-foreground/70">Rel</div>
            <div className="mt-1 font-mono text-[26px] leading-none font-semibold tabular-nums text-foreground">
              {(relevance.total * 100).toFixed(0)}
            </div>
          </div>

          {/* Main column — value, one-line context, only the critical chips */}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="ind-value font-semibold text-foreground">{indicator.value}</span>
              {indicator.state !== "published" && (
                <Badge variant="secondary" className="text-[12px] uppercase tracking-widest">
                  {indicator.state}
                </Badge>
              )}
              {/* Mass-scanner badge stays load-bearing for §2.7 — never hide */}
              {indicator.isMassScanner && <MassScannerBadge />}
              {hubRollup && <PartnerObservationBadge rollup={hubRollup} />}
              {cveSignal && <IndicatorCveDecisionChip signal={cveSignal} />}
              {localObs?.observed && user.workspaceId && (
                <span className="inline-flex items-center rounded border border-foreground/15 px-1.5 py-0.5 text-[11px] uppercase tracking-widest text-foreground/75">
                  Your network · {localObs.encounterCount}
                </span>
              )}
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[14px] text-foreground/70">
              <span className="capitalize text-foreground/80">
                {indicator.activityClass.replace(/_/g, " ")}
              </span>
              <span className="text-foreground/55">·</span>
              <span>{relativeTime(indicator.createdAt)}</span>
              {irMatches.length > 0 && (
                <>
                  <span className="text-foreground/55">·</span>
                  <span className="inline-flex items-center gap-1 rounded border border-foreground/15 bg-foreground/[0.04] dark:bg-black/20 px-1.5 py-0.5 text-[12px] uppercase tracking-widest text-foreground">
                    IR · {irMatches.length}
                  </span>
                </>
              )}
              {featured && (
                <>
                  <span className="text-foreground/55">·</span>
                  <span className="text-[12px] uppercase tracking-widest text-foreground/65">
                    Flagged above
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Recommendation as colored text — no tag chrome on the queue row */}
          <div className="hidden sm:flex shrink-0 flex-col items-end gap-2">
            <DecisionBadge
              action={decision.recommendation.action}
              confidencePct={decision.recommendation.confidencePct}
              variant="text"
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
        className="absolute right-3 top-3 flex h-7 w-7 items-center justify-center rounded-md border border-foreground/12 bg-transparent text-foreground/70 transition-colors hover:border-foreground/15 hover:text-foreground"
      >
        <ChevronDown
          className={`h-3.5 w-3.5 transition-transform ${expanded ? "rotate-180" : ""}`}
        />
      </button>

      {/* Expanded detail — everything that used to live on the primary row */}
      {expanded && (
        <div className="border-t border-foreground/10 px-5 py-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-x-6 gap-y-4 text-[14px]">
            {/* Identity */}
            <div>
              <div className="text-[12px] uppercase tracking-[0.18em] text-foreground/70">Identity</div>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                <Badge variant="outline" className="text-[12px] uppercase tracking-widest">
                  {indicator.type}
                </Badge>
              </div>
              {indicator.threatGroupIds.length > 0 && (
                <div className="mt-2 text-foreground/80">
                  {indicator.threatGroupIds.map((g) => groups.find((x) => x.id === g)?.canonicalName).join(", ")}
                </div>
              )}
              {indicator.tags.length > 0 && (
                <div className="mt-1 text-foreground/70">{indicator.tags.join(" · ")}</div>
              )}
            </div>

            {/* Evidence shape */}
            <div>
              <div className="text-[12px] uppercase tracking-[0.18em] text-foreground/70">
                Evidence shape
              </div>
              <dl className="mt-1.5 space-y-1 text-foreground/70">
                <div className="flex items-center gap-1.5">
                  <FlaskConical className="h-3 w-3" />
                  <dt className="text-[12px] uppercase tracking-[0.18em] text-foreground/70">Records</dt>
                  <dd className="font-mono tabular-nums text-foreground">{evidence.length}</dd>
                </div>
                <div className="flex items-center gap-1.5">
                  <TerminalSquare className="h-3 w-3" />
                  <dt className="text-[12px] uppercase tracking-[0.18em] text-foreground/70">Sources</dt>
                  <dd className="font-mono tabular-nums text-foreground">
                    {new Set(evidence.map((e) => e.sourceId)).size}
                  </dd>
                </div>
              </dl>
            </div>

            {/* Relevance breakdown */}
            <div>
              <div className="text-[12px] uppercase tracking-[0.18em] text-foreground/70">
                Why ranked here
              </div>
              <ul className="mt-1.5 space-y-1 font-mono text-[13px] tabular-nums text-foreground/70">
                <li>internal_observation <span className="text-foreground">{(relevance.internalObservation * 100).toFixed(0)}</span></li>
                <li>ir_alignment <span className="text-foreground">{(relevance.irAlignment * 100).toFixed(0)}</span></li>
                <li>activity_character <span className="text-foreground">{(relevance.activityCharacter * 100).toFixed(0)}</span></li>
                <li>recency <span className="text-foreground">{(relevance.recency * 100).toFixed(0)}</span></li>
                <li>source_agreement <span className="text-foreground">{(relevance.sourceAgreement * 100).toFixed(0)}</span></li>
                <li>cve_urgency <span className="text-foreground">{(relevance.cveUrgency * 100).toFixed(0)}</span></li>
              </ul>
              {cveSignal && (
                <p className="mt-3 text-[13px] leading-relaxed text-foreground/75">
                  {cveSignal.decisionRationale}
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export { computeIRMatches } from "@/lib/ir-match";
