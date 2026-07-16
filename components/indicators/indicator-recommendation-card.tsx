"use client";

import { useState } from "react";
import Link from "next/link";
import { Ban, ChevronDown, Eye, MessageSquareWarning, ShieldCheck } from "lucide-react";
import { useStore } from "@/lib/store";
import type { Case, Evidence, Indicator, IndicatorOrgContext, IntelligenceRequirement, Source, Verdict } from "@/lib/types";
import {
  buildChallengeCaseNote,
  type IndicatorRecommendation,
  type RecommendationAction,
} from "@/lib/indicator-recommendation";
import type { IndicatorHubSignals } from "@/lib/indicator-decision-record";
import {
  contributionImpactLabel,
  formatEvidenceCoverage,
  formatVerdictScore,
} from "@/lib/verdict-display";
import { useIndicatorRecommendation } from "@/components/indicators/use-indicator-recommendation";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { IndicatorOrgContextStrip } from "@/components/indicators/indicator-org-context-strip";
import { ChevronRight, Target } from "lucide-react";

const ACTIVE_CASE_STATUSES = new Set<Case["status"]>(["open", "in_progress", "suspended"]);

const ACTION_STYLES: Record<
  RecommendationAction,
  { border: string; bg: string; icon: typeof Ban; tone: string }
> = {
  block: {
    border: "border-red-400/30",
    bg: "bg-red-500/[0.06]",
    icon: Ban,
    tone: "text-red-200",
  },
  monitor: {
    border: "border-amber-400/30",
    bg: "bg-amber-500/[0.06]",
    icon: Eye,
    tone: "text-amber-200",
  },
  allow: {
    border: "border-emerald-400/25",
    bg: "bg-emerald-500/[0.05]",
    icon: ShieldCheck,
    tone: "text-emerald-200",
  },
};

export function IndicatorRecommendationCard({
  indicator,
  verdict,
  evidence,
  sources,
  linkedCases,
  currentUserId,
  recommendation: recommendationProp,
  orgContext: orgContextProp,
  hubSignals,
  irMatches = [],
  headline,
  defaultExpanded = false,
  onNavigateEvidence,
}: {
  indicator: Indicator;
  verdict: Verdict;
  evidence: Evidence[];
  sources: Record<string, Source>;
  linkedCases: Case[];
  currentUserId: string;
  recommendation?: IndicatorRecommendation;
  orgContext?: IndicatorOrgContext;
  hubSignals?: IndicatorHubSignals;
  irMatches?: IntelligenceRequirement[];
  /** One-line decision summary (from decision record). */
  headline?: string;
  defaultExpanded?: boolean;
  onNavigateEvidence?: () => void;
}) {
  const addCase = useStore((s) => s.addCase);
  const updateCase = useStore((s) => s.updateCase);
  const appendAudit = useStore((s) => s.appendAudit);

  const computed = useIndicatorRecommendation(indicator, verdict, evidence, sources);
  const orgContext = orgContextProp ?? computed.orgContext;
  const recommendation = recommendationProp ?? computed.recommendation;

  const [expanded, setExpanded] = useState(defaultExpanded);
  const [challenging, setChallenging] = useState(false);
  const [rationale, setRationale] = useState("");
  const [submittedCaseId, setSubmittedCaseId] = useState<string | null>(null);

  const style = ACTION_STYLES[recommendation.action];
  const Icon = style.icon;

  function submitChallenge() {
    if (!rationale.trim()) return;

    const noteBody = buildChallengeCaseNote({
      recommendation,
      indicator,
      evidence,
      sources,
      analystRationale: rationale.trim(),
    });

    const note = {
      id: `n_${Math.random().toString(36).slice(2, 8)}`,
      at: new Date().toISOString(),
      authorId: currentUserId,
      body: noteBody,
      mentions: [],
    };

    const existing =
      linkedCases.find((c) => ACTIVE_CASE_STATUSES.has(c.status)) ?? linkedCases[0];

    let caseId: string;
    if (existing) {
      caseId = existing.id;
      updateCase(existing.id, {
        notes: [...(existing.notes ?? []), note],
        timeline: [
          ...(existing.timeline ?? []),
          {
            id: `t_${note.id}`,
            at: note.at,
            kind: "note_added" as const,
            actorId: currentUserId,
            summary: `Challenged ${recommendation.actionLabel.toLowerCase()} recommendation`,
          },
        ],
      });
    } else {
      caseId = `case_${Math.random().toString(36).slice(2, 8)}`;
      const newCase: Case = {
        id: caseId,
        title: `Recommendation challenge · ${indicator.value.slice(0, 48)}`,
        status: "open",
        severity: recommendation.action === "block" ? "elevated" : "routine",
        assignedTo: currentUserId,
        createdAt: new Date().toISOString(),
        intelligenceRequirementIds: [],
        indicatorIds: [indicator.id],
        summary:
          "Analyst challenged the platform recommendation. Review the opening note for rationale and attached evidence trail.",
        notes: [note],
        actions: [],
        timeline: [
          {
            id: `t_${caseId}_1`,
            at: new Date().toISOString(),
            kind: "case_created",
            actorId: currentUserId,
            summary: "Case opened from recommendation challenge",
          },
          {
            id: `t_${caseId}_2`,
            at: note.at,
            kind: "note_added",
            actorId: currentUserId,
            summary: `Challenged ${recommendation.actionLabel.toLowerCase()} recommendation`,
          },
        ],
      };
      addCase(newCase);
    }

    appendAudit({
      actorId: currentUserId,
      actorKind: "user",
      action: "case.note_added",
      resourceKind: "indicator",
      resourceId: indicator.id,
      justification: `Challenged recommendation: ${recommendation.actionLabel}`,
    });

    setSubmittedCaseId(caseId);
    setChallenging(false);
    setRationale("");
  }

  const topReason = recommendation.reasons[0]?.text;
  const topFactors = verdict.decomposition
    .slice()
    .sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution))
    .slice(0, 3);

  return (
    <section
      className={cn(
        "rounded-xl border shadow-sm ring-1 ring-white/[0.03] overflow-hidden",
        style.border,
        style.bg
      )}
    >
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-foreground/[0.03]"
        aria-expanded={expanded}
      >
        <Icon className={cn("h-4 w-4 shrink-0", style.tone)} />
        <div className="min-w-0 flex-1">
          <div className="text-[11px] uppercase tracking-[0.16em] text-foreground/55">
            Recommended action
          </div>
          <div className={cn("text-[15px] font-medium", style.tone)}>
            {recommendation.actionLabel}
          </div>
          {!expanded && (headline || topReason) && (
            <p className="mt-0.5 line-clamp-1 text-[13px] text-foreground/65">
              {headline ?? topReason}
            </p>
          )}
        </div>
        <div className="shrink-0 text-right">
          <div className="font-mono text-[20px] tabular-nums leading-none text-foreground">
            {recommendation.confidencePct}%
          </div>
        </div>
        <ChevronDown
          className={cn(
            "h-4 w-4 shrink-0 text-foreground/55 transition-transform",
            expanded && "rotate-180"
          )}
        />
      </button>

      {expanded && (
        <div className="border-t border-foreground/12 px-4 py-4 space-y-4">
          {hubSignals && (
            <div className="flex flex-wrap gap-2 text-[12px]">
              {hubSignals.hasInternalObservation && (
                <span className="rounded-full border border-amber-400/25 bg-amber-500/10 px-2 py-0.5 text-amber-100">
                  Tenant sighting
                </span>
              )}
              {hubSignals.hasOrgExposure && (
                <span className="rounded-full border border-sky-400/25 bg-sky-500/10 px-2 py-0.5 text-sky-100">
                  Asset intersection
                </span>
              )}
              {hubSignals.irMatchCount > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full border border-violet-400/25 bg-violet-500/10 px-2 py-0.5 text-violet-100">
                  <Target className="h-3 w-3" />
                  {hubSignals.irMatchCount} IR match{hubSignals.irMatchCount === 1 ? "" : "es"}
                </span>
              )}
              {hubSignals.isMassScanner && (
                <span className="rounded-full border border-foreground/15 px-2 py-0.5 text-foreground/75">
                  Mass scanner context
                </span>
              )}
            </div>
          )}

          {orgContext.matchedAssets.length > 0 && (
            <IndicatorOrgContextStrip orgContext={orgContext} />
          )}

          {irMatches.length > 0 && (
            <div className="space-y-1">
              <div className="text-[12px] uppercase tracking-[0.14em] text-foreground/65">
                Intelligence requirements
              </div>
              <ul className="space-y-1">
                {irMatches.slice(0, 3).map((ir) => (
                  <li key={ir.id} className="text-[13px] text-foreground/80">
                    <Link
                      href={`/intelligence/requirements/${ir.id}`}
                      className="hover:text-foreground hover:underline underline-offset-2"
                    >
                      {ir.pir}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {topFactors.length > 0 && (
            <div className="space-y-2">
              <div className="text-[12px] uppercase tracking-[0.14em] text-foreground/65">
                What drove the score
              </div>
              <ul className="space-y-2">
                {topFactors.map((factor) => (
                  <li key={factor.evidenceId} className="text-[13px] text-foreground/78">
                    <p>{factor.explanation}</p>
                    <p className="mt-0.5 text-[12px] text-foreground/55">
                      {contributionImpactLabel(factor.contribution)}
                    </p>
                  </li>
                ))}
              </ul>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-foreground/70">
                <span>
                  Threat score{" "}
                  <span className="font-mono tabular-nums text-foreground">
                    {formatVerdictScore(verdict.score)}
                  </span>
                  {" · "}
                  {formatEvidenceCoverage(verdict.completeness)}
                </span>
                {onNavigateEvidence && (
                  <button
                    type="button"
                    onClick={onNavigateEvidence}
                    className="inline-flex items-center gap-1 font-medium text-foreground/85 hover:text-foreground"
                  >
                    Full decomposition
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          )}

          <ul className="space-y-1.5">
            {recommendation.reasons.map((reason) => (
              <li
                key={reason.id}
                className="flex items-start gap-2 text-[14px] leading-relaxed text-foreground/85"
              >
                <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-primary/50" />
                <span>
                  {reason.text}
                  {reason.evidenceId && onNavigateEvidence && (
                    <button
                      type="button"
                      onClick={onNavigateEvidence}
                      className="ml-1.5 text-[12px] text-foreground/60 underline-offset-2 hover:text-foreground hover:underline"
                    >
                      View evidence
                    </button>
                  )}
                </span>
              </li>
            ))}
          </ul>

          <div className="flex flex-wrap items-center gap-2">
            {!challenging && !submittedCaseId && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="border-foreground/15 bg-foreground/[0.03] text-foreground hover:bg-foreground/[0.06]"
                onClick={() => setChallenging(true)}
              >
                <MessageSquareWarning className="h-3.5 w-3.5" />
                Challenge
              </Button>
            )}
            {submittedCaseId && (
              <Link
                href={`/workbench/cases?selected=${submittedCaseId}`}
                className="inline-flex items-center gap-1.5 rounded-md border border-foreground/30 bg-foreground/[0.04] dark:bg-black/20 px-3 py-1.5 text-[13px] text-foreground hover:border-foreground/60"
              >
                View challenge in case →
              </Link>
            )}
          </div>

          {challenging && (
            <div className="space-y-3 rounded-lg border border-foreground/10 bg-foreground/[0.04] dark:bg-black/20 p-3">
              <p className="text-[13px] text-foreground/75">
                Explain why you disagree. Your rationale and evidence trail attach to the case
                note.
              </p>
              <Textarea
                value={rationale}
                onChange={(e) => setRationale(e.target.value)}
                placeholder="e.g. Known partner infrastructure — false positive from shared CDN egress"
                rows={3}
                className="border-foreground/10 bg-foreground/[0.05] dark:bg-black/30 text-[14px] text-foreground"
              />
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  disabled={!rationale.trim()}
                  className="bg-primary text-primary-foreground hover:bg-primary/90"
                  onClick={submitChallenge}
                >
                  Post challenge to case
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="border-foreground/15 text-foreground"
                  onClick={() => {
                    setChallenging(false);
                    setRationale("");
                  }}
                >
                  Cancel
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
