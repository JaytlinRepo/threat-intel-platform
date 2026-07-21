"use client";
import { useState } from "react";
import Link from "next/link";
import { useStore, useSourcesMap, useEvidenceFor } from "@/lib/store";
import type { Indicator, Verdict } from "@/lib/types";
import { computeIndicatorVerdict } from "@/lib/indicator-verdict";
import { computeRelevance } from "@/lib/relevance";
import { buildIndicatorDecisionRecord } from "@/lib/indicator-decision-record";
import { computeIRMatches } from "@/lib/ir-match";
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

  const cveSignal = computeIndicatorCveSignal({
    indicatorId: indicator.id,
    indicatorCveLinks,
    vulnerabilities,
    evidence,
    tenantAssets,
  });
  const verdict: Verdict = computeIndicatorVerdict(
    indicator,
    evidence,
    sources,
    null,
    new Date(),
    cveSignal
  );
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
        "group relative border-b border-foreground/[0.06] transition-colors last:border-b-0",
        expanded ? "bg-foreground/[0.03]" : "hover:bg-foreground/[0.02]"
      )}
    >
      <div className="relative grid grid-cols-[2.75rem_minmax(0,1fr)_1.75rem] items-center gap-x-3 px-3 py-2 sm:grid-cols-[2.75rem_minmax(0,1fr)_6.5rem_10.25rem_1.75rem]">
        <Link
          href={`/indicators/${indicator.id}`}
          className="absolute inset-0 z-0"
          aria-label={`Open ${indicator.value}`}
        />

        <div className="relative z-10 flex flex-col items-center justify-center leading-none pointer-events-none">
          <div className="text-[10px] uppercase tracking-[0.14em] text-foreground/50">Rel</div>
          <div className="mt-0.5 font-mono text-[18px] font-semibold tabular-nums text-foreground">
            {(relevance.total * 100).toFixed(0)}
          </div>
        </div>

        <div className="relative z-10 min-w-0 py-0.5 pointer-events-none">
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="ind-value truncate font-semibold text-foreground">
              {indicator.value}
            </span>
            {indicator.state !== "published" && (
              <Badge
                variant="secondary"
                className="shrink-0 text-[10px] uppercase tracking-widest"
              >
                {indicator.state}
              </Badge>
            )}
            {indicator.isMassScanner && <MassScannerBadge />}
            {hubRollup && <PartnerObservationBadge rollup={hubRollup} />}
            {cveSignal && <IndicatorCveDecisionChip signal={cveSignal} />}
            {localObs?.observed && user.workspaceId && (
              <span className="inline-flex shrink-0 items-center rounded border border-foreground/15 px-1.5 py-0.5 text-[10px] uppercase tracking-widest text-foreground/75">
                Your network · {localObs.encounterCount}
              </span>
            )}
          </div>
          <div className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] leading-none text-foreground/65">
            <span className="capitalize text-foreground/75">
              {indicator.activityClass.replace(/_/g, " ")}
            </span>
            <span className="text-foreground/40" aria-hidden>
              ·
            </span>
            <span className="tabular-nums">{relativeTime(indicator.createdAt)}</span>
            {irMatches.length > 0 && (
              <>
                <span className="text-foreground/40" aria-hidden>
                  ·
                </span>
                <span className="inline-flex h-4 items-center rounded border border-foreground/15 bg-foreground/[0.04] px-1.5 text-[10px] uppercase leading-none tracking-widest text-foreground dark:bg-black/20">
                  IR · {irMatches.length}
                </span>
              </>
            )}
            {featured && (
              <>
                <span className="text-foreground/40" aria-hidden>
                  ·
                </span>
                  <span className="text-[10px] uppercase tracking-widest text-foreground/60">
                    In inbox
                  </span>
              </>
            )}
          </div>
        </div>

        <div className="relative z-10 hidden justify-end pointer-events-none sm:flex">
          <DecisionBadge
            action={decision.recommendation.action}
            confidencePct={decision.recommendation.confidencePct}
            variant="text"
            className="w-full justify-end tabular-nums"
          />
        </div>

        <div className="relative z-10 hidden justify-end pointer-events-none sm:flex">
          <ScoreChip
            {...verdictChipProps(verdict)}
            variant="compact"
            className="w-full"
          />
        </div>

        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          aria-label={expanded ? "Hide details" : "Show details"}
          className="relative z-10 flex h-7 w-7 items-center justify-center justify-self-end rounded text-foreground/55 transition-colors hover:bg-foreground/[0.06] hover:text-foreground"
        >
          <ChevronDown
            className={`h-3.5 w-3.5 transition-transform ${expanded ? "rotate-180" : ""}`}
          />
        </button>
      </div>

      {expanded && (
        <div className="border-t border-foreground/[0.06] px-3 py-2.5 pl-[3.75rem]">
          <div className="mb-3 flex flex-wrap items-center gap-3 sm:hidden">
            <DecisionBadge
              action={decision.recommendation.action}
              confidencePct={decision.recommendation.confidencePct}
              variant="text"
            />
            <ScoreChip {...verdictChipProps(verdict)} variant="compact" />
          </div>
          <div className="grid grid-cols-1 gap-x-5 gap-y-3 text-[13px] md:grid-cols-3">
            <div>
              <div className="text-[10px] uppercase tracking-[0.14em] text-foreground/50">
                Identity
              </div>
              <div className="mt-1 flex flex-wrap gap-1">
                <Badge variant="outline" className="text-[10px] uppercase tracking-widest">
                  {indicator.type}
                </Badge>
              </div>
              {indicator.threatGroupIds.length > 0 && (
                <div className="mt-1.5 text-foreground/80">
                  {indicator.threatGroupIds
                    .map((g) => groups.find((x) => x.id === g)?.canonicalName)
                    .join(", ")}
                </div>
              )}
              {indicator.tags.length > 0 && (
                <div className="mt-0.5 text-foreground/65">{indicator.tags.join(" · ")}</div>
              )}
            </div>

            <div>
              <div className="text-[10px] uppercase tracking-[0.14em] text-foreground/50">
                Evidence shape
              </div>
              <dl className="mt-1 space-y-0.5 text-foreground/70">
                <div className="flex items-center gap-1.5">
                  <FlaskConical className="h-3 w-3" />
                  <dt className="text-[10px] uppercase tracking-[0.14em] text-foreground/50">
                    Records
                  </dt>
                  <dd className="font-mono tabular-nums text-foreground">{evidence.length}</dd>
                </div>
                <div className="flex items-center gap-1.5">
                  <TerminalSquare className="h-3 w-3" />
                  <dt className="text-[10px] uppercase tracking-[0.14em] text-foreground/50">
                    Sources
                  </dt>
                  <dd className="font-mono tabular-nums text-foreground">
                    {new Set(evidence.map((e) => e.sourceId)).size}
                  </dd>
                </div>
              </dl>
            </div>

            <div>
              <div className="text-[10px] uppercase tracking-[0.14em] text-foreground/50">
                Why ranked here
              </div>
              <ul className="mt-1 space-y-0.5 font-mono text-[12px] tabular-nums text-foreground/65">
                <li>
                  internal_observation{" "}
                  <span className="text-foreground">
                    {(relevance.internalObservation * 100).toFixed(0)}
                  </span>
                </li>
                <li>
                  ir_alignment{" "}
                  <span className="text-foreground">
                    {(relevance.irAlignment * 100).toFixed(0)}
                  </span>
                </li>
                <li>
                  activity_character{" "}
                  <span className="text-foreground">
                    {(relevance.activityCharacter * 100).toFixed(0)}
                  </span>
                </li>
                <li>
                  recency{" "}
                  <span className="text-foreground">{(relevance.recency * 100).toFixed(0)}</span>
                </li>
                <li>
                  source_agreement{" "}
                  <span className="text-foreground">
                    {(relevance.sourceAgreement * 100).toFixed(0)}
                  </span>
                </li>
                <li>
                  cve_urgency{" "}
                  <span className="text-foreground">
                    {(relevance.cveUrgency * 100).toFixed(0)}
                  </span>
                </li>
              </ul>
              {cveSignal && (
                <p className="mt-2 text-[12px] leading-relaxed text-foreground/70">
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
