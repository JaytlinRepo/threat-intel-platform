"use client";

// Team › Calibration — admin-only. Assessment accuracy for the CTI lead:
// Brier score, reliability bins, and per-analyst quality.

import { useMemo } from "react";
import { useStore } from "@/lib/store";
import { useIsAdmin } from "@/components/profile/use-current-user";
import { ProfileAdminDenied } from "@/components/profile/profile-detail-shared";
import { TooltipInfo } from "@/components/ui/tooltip-info";
import {
  calibrationCurve,
  summarizeLedger,
} from "@/lib/outcome-ledger/metrics";
import type { LabeledOutcome } from "@/lib/outcome-ledger/ledger";
import { snapshotScoringParams } from "@/lib/scoring-params";
import { bucketFromScore } from "@/lib/scoring";
import type { PlatformEvent } from "@/lib/types";
import { cn, pct } from "@/lib/utils";

function labeledFromDispositionEvents(input: {
  events: PlatformEvent[];
  indicatorById: Map<string, { value: string; type: string }>;
}): LabeledOutcome[] {
  const params = snapshotScoringParams();
  const out: LabeledOutcome[] = [];
  for (const event of input.events) {
    if (event.kind !== "disposition.received") continue;
    // Exclude agent-recorded dispositions. This is human-ground-truth
    // calibration — the number a CTI lead shows their CISO. Mixing in
    // agent labels reports a Brier score about a different population than the
    // one the header claims. (recordedByKind, not analystConfirmed, is the
    // provenance marker: analystConfirmed:false is also set by connector
    // telemetry and human-provisional entries.)
    if (event.payload.recordedByKind === "service_principal") continue;
    const outcome = event.payload.outcome;
    const indicatorId = event.payload.indicatorId;
    const score = event.payload.verdictScoreAtTime;
    if (!outcome || !indicatorId || score == null) continue;
    const dispositionLabel =
      outcome === "false_positive"
        ? "confirmed_benign"
        : outcome === "blocked" || outcome === "bypassed"
          ? "confirmed_malicious"
          : null;
    if (!dispositionLabel) continue;
    const indicator = input.indicatorById.get(indicatorId);
    if (!indicator) continue;
    out.push({
      verdict: {
        tenantId: "local",
        indicatorId,
        value: indicator.value,
        type: indicator.type as LabeledOutcome["verdict"]["type"],
        scoredAt: event.at,
        score,
        bucket: bucketFromScore(score),
        confidence: 0.7,
        sourceCount: 1,
        pinnedParams: params,
      },
      outcome: {
        indicatorId,
        disposition: dispositionLabel,
        revealedAt: event.at,
        revealingSources: ["disposition"],
      },
    });
  }
  return out;
}

export default function TeamQualityPage() {
  const users = useStore((s) => s.users);
  const indicators = useStore((s) => s.indicators);
  const events = useStore((s) => s.events);
  const isAdmin = useIsAdmin();

  const { summary, bins, analystRows } = useMemo(() => {
    const indicatorById = new Map(
      indicators.map((indicator) => [
        indicator.id,
        { value: indicator.value, type: indicator.type },
      ])
    );
    const labeled = labeledFromDispositionEvents({
      events,
      indicatorById,
    });
    const summary = summarizeLedger(labeled);
    const bins = calibrationCurve(labeled);
    const analystRows = users
      .filter((u) => u.role !== "admin")
      .map((u) => ({
        id: u.id,
        fullName: u.fullName,
        positionTitle: u.positionTitle ?? "—",
        team: u.team,
        qualityScore: u.qualityScore ?? null,
        overrideRate: u.overrideRate ?? null,
      }))
      .sort((a, b) => (b.qualityScore ?? 0) - (a.qualityScore ?? 0));
    return { summary, bins, analystRows };
  }, [users, indicators, events]);

  if (!isAdmin) return <ProfileAdminDenied />;

  return (
    <div className="space-y-8">
      <header>
        <div className="flex items-center gap-2">
          <h2 className="text-[20px] font-medium text-foreground">Team calibration</h2>
          <TooltipInfo>
            Assessment accuracy against resolved dispositions — Brier score and reliability by
            score band. What a CTI lead shows their CISO.
          </TooltipInfo>
        </div>
        <p className="mt-2 max-w-2xl text-[14px] leading-relaxed text-foreground/70">
          Resolution capture on cases and dispositions feeds this report. Lower Brier is better.
        </p>
      </header>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          label="Brier score"
          value={summary.brier == null ? "—" : summary.brier.toFixed(3)}
          hint="Lower is better"
        />
        <MetricCard
          label="Resolved outcomes"
          value={String(summary.revealed)}
          hint={`${summary.confirmedMalicious} malicious · ${summary.confirmedBenign} benign`}
        />
        <MetricCard
          label="Calibration monotonicity"
          value={pct(summary.calibrationMonotonicity)}
          hint="Adjacent bands should not decrease"
        />
        <MetricCard
          label="Blind spots"
          value={String(summary.blindSpotCount)}
          hint="Low score → later confirmed malicious"
        />
      </div>

      <section className="overflow-hidden rounded-xl border border-foreground/10">
        <div className="border-b border-foreground/[0.06] px-4 py-3">
          <h3 className="text-[14px] font-medium text-foreground">Reliability by score band</h3>
        </div>
        <table className="w-full text-[14px]">
          <thead className="bg-foreground/[0.02] text-[12px] uppercase tracking-widest text-foreground/70">
            <tr>
              <th className="px-4 py-2 text-left font-medium">Band</th>
              <th className="px-4 py-2 text-right font-medium">n</th>
              <th className="px-4 py-2 text-right font-medium">Revealed</th>
              <th className="px-4 py-2 text-right font-medium">Observed malicious</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-foreground/[0.06]">
            {bins.map((bin) => (
              <tr key={bin.label}>
                <td className="px-4 py-2.5 font-mono text-[13px]">{bin.label}</td>
                <td className="px-4 py-2.5 text-right tabular-nums">{bin.total}</td>
                <td className="px-4 py-2.5 text-right tabular-nums">{bin.revealed}</td>
                <td className="px-4 py-2.5 text-right tabular-nums text-foreground/80">
                  {bin.observedMaliciousRate == null ? "—" : pct(bin.observedMaliciousRate)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="overflow-hidden rounded-xl border border-foreground/10">
        <div className="border-b border-foreground/[0.06] px-4 py-3">
          <h3 className="text-[14px] font-medium text-foreground">Per-analyst quality</h3>
        </div>
        <table className="w-full text-[14px]">
          <thead className="bg-foreground/[0.02] text-[12px] uppercase tracking-widest text-foreground/70">
            <tr>
              <th className="px-4 py-2 text-left font-medium">Analyst</th>
              <th className="px-4 py-2 text-left font-medium">Team</th>
              <th className="px-4 py-2 text-right font-medium">Quality</th>
              <th className="px-4 py-2 text-right font-medium">Override rate</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-foreground/[0.06]">
            {analystRows.map((row) => (
              <tr key={row.id}>
                <td className="px-4 py-2.5 text-foreground">
                  <div>{row.fullName}</div>
                  <div className="text-[12px] text-foreground/65">{row.positionTitle}</div>
                </td>
                <td className="px-4 py-2.5 text-[13px] capitalize text-foreground/70">
                  {row.team.replace(/_/g, " ")}
                </td>
                <td
                  className={cn(
                    "px-4 py-2.5 text-right font-mono tabular-nums",
                    row.qualityScore === null
                      ? "text-foreground/55"
                      : row.qualityScore >= 0.8
                        ? "text-emerald-300"
                        : row.qualityScore >= 0.65
                          ? "text-foreground"
                          : "text-amber-800 dark:text-amber-300"
                  )}
                >
                  {row.qualityScore === null ? "—" : pct(row.qualityScore)}
                </td>
                <td className="px-4 py-2.5 text-right font-mono tabular-nums text-foreground/70">
                  {row.overrideRate === null ? "—" : pct(row.overrideRate)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}

function MetricCard({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint: string;
}) {
  return (
    <div className="rounded-xl border border-foreground/[0.08] px-4 py-3">
      <div className="text-[12px] uppercase tracking-[0.14em] text-foreground/55">{label}</div>
      <div className="mt-1 text-[22px] font-medium tabular-nums text-foreground">{value}</div>
      <div className="mt-1 text-[12px] text-foreground/55">{hint}</div>
    </div>
  );
}
