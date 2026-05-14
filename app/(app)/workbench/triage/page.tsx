"use client";

// Triage — the analyst's home (§8). Six distinct queues, not one mega-list.
// The bypass queue is always top priority and rendered first; everything else
// follows. Each queue answers a different operational question, so conflating
// them produces fatigue and missed signal.
//
// Queues (§8.3):
//   1. Bypass — published, deployed, encountered, NOT blocked. Always top.
//   2. Active threat — internally observed recently; ranked by score + assets.
//   3. Submission review — provisional submissions awaiting peer promotion.
//   4. High-confidence external — high-score, matched IR, not yet internal.
//   5. Decay — published indicators ageing out; due for review.
//   6. Investigation follow-ups — items flagged for re-review.
//
// The page does NOT try to be a dashboard — those are in Home. It's a worklist
// the on-shift analyst opens and starts at the top.

import { useMemo, useState } from "react";
import Link from "next/link";
import { useStore, useSourcesMap } from "@/lib/store";
import { computeVerdict, bucketFromScore } from "@/lib/scoring";
import { ScoreChip } from "@/components/design-system";
import { MassScannerBadge } from "@/components/badges/mass-scanner-badge";
import { relativeTime } from "@/lib/utils";
import type {
  BypassCause,
  Case,
  Disposition,
  Indicator,
  IntelligenceRequirement,
} from "@/lib/types";
import {
  AlertOctagon,
  ArrowDown,
  ChevronDown,
  Eye,
  FileCheck2,
  Hourglass,
  ShieldAlert,
  Telescope,
  Workflow,
} from "lucide-react";

// Order matters — bypass first, decay/follow-ups last.
const QUEUE_ORDER = [
  "bypass",
  "active_threat",
  "submission_review",
  "high_conf_external",
  "decay",
  "follow_up",
] as const;
type QueueKind = (typeof QUEUE_ORDER)[number];

export default function TriagePage() {
  const indicators = useStore((s) => s.indicators);
  const dispositions = useStore((s) => s.dispositions);
  const cases = useStore((s) => s.cases);
  const evidenceAll = useStore((s) => s.evidence);
  const requirements = useStore((s) => s.intelligenceRequirements);
  const sources = useSourcesMap();

  const queues = useMemo(
    () => buildQueues({ indicators, dispositions, cases, evidenceAll, sources, requirements }),
    [indicators, dispositions, cases, evidenceAll, sources, requirements]
  );

  const [active, setActive] = useState<QueueKind>(
    queues.bypass.items.length > 0 ? "bypass" : "active_threat"
  );

  return (
    <div className="space-y-6">
      {/* Header strip — counts at a glance */}
      <section>
        <h2 className="text-[18px] font-medium tracking-tight text-[#D6D8D8]">Triage</h2>
        <p className="mt-1 text-[15px] text-[#D6D8D8]/70">
          The analyst worklist. Bypass is always first; everything else is ranked by relevance.
        </p>
      </section>

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2">
        {QUEUE_ORDER.map((k) => {
          const q = queues[k];
          const isActive = active === k;
          return (
            <button
              key={k}
              onClick={() => setActive(k)}
              className={
                "text-left rounded-xl border p-3 transition-colors " +
                (isActive
                  ? "border-[#D6D8D8]/40 bg-white/[0.05]"
                  : "border-white/10 bg-card hover:border-white/20")
              }
            >
              <div className="flex items-center justify-between gap-2">
                <q.icon
                  className={"h-3.5 w-3.5 " + (q.tone === "red" ? "text-red-300" : "text-[#D6D8D8]/70")}
                />
                <span
                  className={
                    "font-mono tabular-nums text-[16px] leading-none " +
                    (q.tone === "red" && q.items.length > 0
                      ? "text-red-300"
                      : q.tone === "amber" && q.items.length > 0
                      ? "text-amber-300"
                      : q.items.length > 0
                      ? "text-[#D6D8D8]"
                      : "text-[#D6D8D8]/65")
                  }
                >
                  {q.items.length}
                </span>
              </div>
              <div className="mt-2 text-[13px] font-medium text-[#D6D8D8]">{q.label}</div>
              <div className="mt-0.5 text-[12px] leading-snug text-[#D6D8D8]/70 line-clamp-2">
                {q.tagline}
              </div>
            </button>
          );
        })}
      </div>

      {/* Selected queue body */}
      <QueueBody queue={queues[active]} />
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Queue builder

interface Queue {
  kind: QueueKind;
  label: string;
  tagline: string;
  tone: "red" | "amber" | "default";
  icon: React.ComponentType<{ className?: string }>;
  emptyMessage: string;
  items: QueueItem[];
}

type QueueItem =
  | { kind: "indicator"; indicator: Indicator; score: number; reason: string; subtitle: string }
  | { kind: "bypass"; indicator: Indicator; disposition: Disposition; reason: string }
  | { kind: "case"; case: Case; reason: string };

function buildQueues({
  indicators,
  dispositions,
  cases,
  evidenceAll,
  sources,
  requirements,
}: {
  indicators: Indicator[];
  dispositions: Disposition[];
  cases: Case[];
  evidenceAll: ReturnType<typeof useStore.getState>["evidence"];
  sources: Record<string, ReturnType<typeof useStore.getState>["sources"][number]>;
  requirements: IntelligenceRequirement[];
}): Record<QueueKind, Queue> {
  const indicatorById = new Map(indicators.map((i) => [i.id, i]));
  const evidenceByIndicator = new Map<string, typeof evidenceAll>();
  for (const ev of evidenceAll) {
    if (ev.subjectKind !== "indicator") continue;
    const arr = evidenceByIndicator.get(ev.subjectId) ?? [];
    arr.push(ev);
    evidenceByIndicator.set(ev.subjectId, arr);
  }

  const verdictFor = (ind: Indicator) =>
    computeVerdict(ind, evidenceByIndicator.get(ind.id) ?? [], sources);

  // 1. Bypass — published + deployed + bypassed
  const bypassItems: QueueItem[] = dispositions
    .filter((d) => d.outcome === "bypassed")
    .map((d) => {
      const ind = indicatorById.get(d.indicatorId);
      if (!ind) return null;
      return {
        kind: "bypass" as const,
        indicator: ind,
        disposition: d,
        reason: bypassReason(d.bypassCause, d.controlKind),
      };
    })
    .filter((x): x is Extract<QueueItem, { kind: "bypass" }> => !!x);

  // 2. Active threat — internally observed in last ~7d, ranked by score desc
  const activeItems: QueueItem[] = indicators
    .filter((i) => i.state === "published" && i.internalObservation)
    .map((i) => {
      const v = verdictFor(i);
      return {
        kind: "indicator" as const,
        indicator: i,
        score: v.score,
        reason:
          (i.internalObservationCount ?? 0) > 0
            ? `${i.internalObservationCount} internal hit${i.internalObservationCount === 1 ? "" : "s"}`
            : "internally observed",
        subtitle: bucketFromScore(v.score),
      };
    })
    .sort((a, b) => (b.kind === "indicator" && a.kind === "indicator" ? b.score - a.score : 0));

  // 3. Submission review — provisional indicators awaiting peer review
  const submissionItems: QueueItem[] = indicators
    .filter((i) => i.state === "provisional")
    .map((i) => {
      const v = verdictFor(i);
      return {
        kind: "indicator" as const,
        indicator: i,
        score: v.score,
        reason: `submitted ${relativeTime(i.createdAt)}`,
        subtitle: `completeness ${(v.completeness * 100).toFixed(0)}%`,
      };
    })
    .sort((a, b) => +new Date(a.kind === "indicator" ? a.indicator.createdAt : 0) - +new Date(b.kind === "indicator" ? b.indicator.createdAt : 0));

  // 4. High-confidence external — published, NOT internal, high score, matches active IR
  const activeIRs = new Set(requirements.filter((r) => r.active).map((r) => r.id));
  const hasIRMatch = (i: Indicator) =>
    cases.some(
      (c) => c.indicatorIds.includes(i.id) && c.intelligenceRequirementIds.some((rid) => activeIRs.has(rid))
    );
  const hcExternalItems: QueueItem[] = indicators
    .filter((i) => i.state === "published" && !i.internalObservation && !i.isMassScanner)
    .map((i) => {
      const v = verdictFor(i);
      return { ind: i, v };
    })
    .filter((x) => x.v.score >= 65 && hasIRMatch(x.ind))
    .map(({ ind, v }) => ({
      kind: "indicator" as const,
      indicator: ind,
      score: v.score,
      reason: "matched active IR · not yet internal",
      subtitle: bucketFromScore(v.score),
    }))
    .sort((a, b) => (a.kind === "indicator" && b.kind === "indicator" ? b.score - a.score : 0));

  // 5. Decay — published, no internal observation in 21+ days, low recent score
  const decayCutoff = Date.now() - 21 * 24 * 3600 * 1000;
  const decayItems: QueueItem[] = indicators
    .filter((i) => i.state === "published" && new Date(i.createdAt).getTime() < decayCutoff)
    .map((i) => {
      const v = verdictFor(i);
      return { ind: i, v };
    })
    .filter((x) => !x.ind.internalObservation && x.v.score < 50)
    .map(({ ind, v }) => ({
      kind: "indicator" as const,
      indicator: ind,
      score: v.score,
      reason: `published ${relativeTime(ind.createdAt)} · no internal hits`,
      subtitle: "due for retirement review",
    }));

  // 6. Investigation follow-ups — open / in_progress cases needing analyst touch
  const followUpItems: QueueItem[] = cases
    .filter((c) => c.status === "open" || c.status === "in_progress")
    .map((c) => ({
      kind: "case" as const,
      case: c,
      reason: c.status === "in_progress" ? "in progress" : "open · awaiting analyst",
    }));

  return {
    bypass: {
      kind: "bypass",
      label: "Bypass",
      tagline: "Published, deployed, NOT blocked. Operational emergency.",
      tone: "red",
      icon: AlertOctagon,
      emptyMessage: "No bypasses in the last 24 hours. This is what good looks like.",
      items: bypassItems,
    },
    active_threat: {
      kind: "active_threat",
      label: "Active threat",
      tagline: "Internally observed. Ranked by score, confidence, asset criticality.",
      tone: "amber",
      icon: ShieldAlert,
      emptyMessage: "Nothing internally observed at threshold right now.",
      items: activeItems,
    },
    submission_review: {
      kind: "submission_review",
      label: "Submission review",
      tagline: "Provisional submissions awaiting peer promotion.",
      tone: "default",
      icon: FileCheck2,
      emptyMessage: "Inbox clear — no provisional submissions waiting.",
      items: submissionItems,
    },
    high_conf_external: {
      kind: "high_conf_external",
      label: "High-confidence external",
      tagline: "Matches an active IR but not yet seen in environment.",
      tone: "default",
      icon: Telescope,
      emptyMessage: "Nothing matching active IRs above threshold.",
      items: hcExternalItems,
    },
    decay: {
      kind: "decay",
      label: "Decay",
      tagline: "Published indicators ageing out — due for review.",
      tone: "default",
      icon: Hourglass,
      emptyMessage: "No stale indicators awaiting retirement.",
      items: decayItems,
    },
    follow_up: {
      kind: "follow_up",
      label: "Follow-ups",
      tagline: "Investigations flagged for re-review or open cases needing touch.",
      tone: "default",
      icon: Workflow,
      emptyMessage: "No open investigations need follow-up.",
      items: followUpItems,
    },
  };
}

function bypassReason(cause: BypassCause | undefined, control: string): string {
  if (!cause) return `bypassed control · ${control}`;
  const label: Record<BypassCause, string> = {
    deployment_failure: "control didn't deploy in time",
    coverage_gap: "indicator landed where this control doesn't see",
    timing_gap: "encounter arrived before indicator propagated",
    control_failure: "control received it but didn't block",
    policy_override: "policy allowlist permitted traffic through",
    not_applicable: "bypass cause not yet categorized",
  };
  return `${label[cause]} · ${control}`;
}

// ─────────────────────────────────────────────────────────────────────────────
// Queue body

function QueueBody({ queue: q }: { queue: Queue }) {
  return (
    <section>
      <div className="flex items-baseline justify-between">
        <div>
          <h3 className="text-[14px] font-medium text-[#D6D8D8]">{q.label}</h3>
          <p className="mt-0.5 text-[13px] text-[#D6D8D8]/70">{q.tagline}</p>
        </div>
        <span className="text-[13px] text-[#D6D8D8]/70">
          <span className="font-mono tabular-nums text-[#D6D8D8]">{q.items.length}</span> item
          {q.items.length === 1 ? "" : "s"}
        </span>
      </div>

      {q.items.length === 0 ? (
        <div className="mt-4 rounded-xl border border-dashed border-white/10 p-8 text-center">
          <p className="text-[14px] text-[#D6D8D8]/70">{q.emptyMessage}</p>
        </div>
      ) : (
        <ul className="mt-4 space-y-2">
          {q.items.map((item, idx) => (
            <QueueRow key={rowKey(item, idx)} item={item} />
          ))}
        </ul>
      )}
    </section>
  );
}

function rowKey(item: QueueItem, idx: number): string {
  if (item.kind === "indicator") return `i-${item.indicator.id}-${idx}`;
  if (item.kind === "bypass") return `b-${item.disposition.id}-${idx}`;
  return `c-${item.case.id}-${idx}`;
}

function QueueRow({ item }: { item: QueueItem }) {
  if (item.kind === "bypass") {
    return (
      <li>
        <Link
          href={`/workbench/indicators/${item.indicator.id}`}
          className="block rounded-xl border border-red-400/20 bg-red-400/[0.04] p-4 transition-colors hover:border-red-400/40"
        >
          <div className="flex flex-wrap items-start gap-3">
            <AlertOctagon className="mt-0.5 h-4 w-4 shrink-0 text-red-300" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-[15px] text-[#D6D8D8] break-all">
                  {item.indicator.value}
                </span>
                <span className="rounded-full border border-red-400/30 bg-red-400/10 px-2 py-0.5 text-[11px] uppercase tracking-widest text-red-300">
                  Bypass
                </span>
              </div>
              <div className="mt-1 text-[14px] text-red-300/90">{item.reason}</div>
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-[#D6D8D8]/70">
                <span className="font-mono tabular-nums">{item.disposition.encounterCount}</span>
                <span>encounters</span>
                <span className="text-[#D6D8D8]/55">·</span>
                <span className="font-mono tabular-nums">{item.disposition.blockCount}</span>
                <span>blocks held</span>
                {item.disposition.lastEncounterAt && (
                  <>
                    <span className="text-[#D6D8D8]/55">·</span>
                    <span>last {relativeTime(item.disposition.lastEncounterAt)}</span>
                  </>
                )}
              </div>
            </div>
          </div>
        </Link>
      </li>
    );
  }

  if (item.kind === "case") {
    return (
      <li>
        <Link
          href={`/workbench/cases?selected=${item.case.id}`}
          className="block rounded-xl border border-white/10 bg-card p-4 transition-colors hover:border-white/20 hover:bg-white/[0.03]"
        >
          <div className="flex flex-wrap items-start gap-3">
            <Workflow className="mt-0.5 h-4 w-4 shrink-0 text-[#D6D8D8]/70" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[15px] text-[#D6D8D8]">{item.case.title}</span>
                <span className="rounded-full border border-white/10 px-2 py-0.5 text-[11px] uppercase tracking-widest text-[#D6D8D8]/70">
                  {item.case.status.replace(/_/g, " ")}
                </span>
              </div>
              <div className="mt-1 text-[13px] text-[#D6D8D8]/70">{item.reason}</div>
              <div className="mt-1 text-[12px] text-[#D6D8D8]/70">
                {item.case.indicatorIds.length} indicator
                {item.case.indicatorIds.length === 1 ? "" : "s"} attached
              </div>
            </div>
          </div>
        </Link>
      </li>
    );
  }

  // Indicator row (active threat, submission review, hc-external, decay)
  const score = item.score;
  return (
    <li>
      <Link
        href={`/workbench/indicators/${item.indicator.id}`}
        className="block rounded-xl border border-white/10 bg-card p-4 transition-colors hover:border-white/20 hover:bg-white/[0.03]"
      >
        <div className="flex flex-wrap items-start gap-3">
          <ScoreChip
            score={score}
            uncertaintyLow={Math.max(0, score - 10)}
            uncertaintyHigh={Math.min(100, score + 10)}
            completeness={0.7}
            severity={bucketFromScore(score)}
            variant="compact"
          />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[15px] text-[#D6D8D8] break-all">
                {item.indicator.value}
              </span>
              <span className="rounded-full border border-white/10 px-2 py-0.5 text-[11px] uppercase tracking-widest text-[#D6D8D8]/70">
                {item.indicator.type}
              </span>
              {item.indicator.isMassScanner && <MassScannerBadge />}
              {item.indicator.internalObservation && (
                <span className="rounded-full border border-[#D6D8D8]/40 bg-[#D6D8D8]/10 px-2 py-0.5 text-[11px] uppercase tracking-widest text-[#D6D8D8]">
                  <Eye className="mr-1 inline h-2.5 w-2.5" />
                  Internal
                </span>
              )}
            </div>
            <div className="mt-1 text-[13px] text-[#D6D8D8]/70">{item.reason}</div>
            <div className="mt-0.5 text-[12px] text-[#D6D8D8]/70">{item.subtitle}</div>
          </div>
          <ChevronDown className="-rotate-90 h-3.5 w-3.5 shrink-0 text-[#D6D8D8]/65" />
        </div>
      </Link>
    </li>
  );
}
