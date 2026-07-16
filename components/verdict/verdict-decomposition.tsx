"use client";

// Three-layer verdict decomposition — §4.2 / §4.5.
// The §21.8 "verdict transparency" sales pitch lives or dies on this surface:
// every number a customer sees should be inspectable down to its inputs.
//
//   Layer 1 — per-evidence contribution (signed magnitude, weight, recency)
//   Layer 2 — independence-weighted aggregation (collapsing correlated sources)
//   Layer 3 — verdict assembly (base + evidence + internal bonus, clamp, completeness)
//
// The view is collapsible per layer so analysts who only want the answer
// don't have to scroll the math, but it's always one click away.

import { SCORE_MASS_SCANNER_CEILING } from "@/lib/scoring";
import { useState } from "react";
import { useStore, useSourcesMap } from "@/lib/store";
import type { Evidence, Source, Verdict } from "@/lib/types";
import { SourcePill } from "@/components/design-system";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ChevronDown } from "lucide-react";

/**
 * `sources` / `evidence` default to the Zustand store (enterprise indicator page).
 * Surfaces without a populated store — e.g. the Analyst IDE lookup — pass the
 * verdict's own sources and evidence so Layer 1 can render source/claim detail.
 */
export function VerdictDecomposition({
  verdict,
  sources,
  evidence,
}: {
  verdict: Verdict;
  sources?: Record<string, Source>;
  evidence?: Evidence[];
}) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-[15px] font-semibold text-foreground">Decomposition</h3>
        <span className="font-mono text-[12px] text-foreground/70">model {verdict.modelVersion}</span>
      </div>
      <Layer1PerEvidence verdict={verdict} sources={sources} evidence={evidence} />
      <Layer2Aggregation verdict={verdict} />
      <Layer3Assembly verdict={verdict} />
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Layer 1 — per-evidence factors (the math at the leaf)

function Layer1PerEvidence({
  verdict,
  sources: sourcesProp,
  evidence: evidenceProp,
}: {
  verdict: Verdict;
  sources?: Record<string, Source>;
  evidence?: Evidence[];
}) {
  const storeSources = useSourcesMap();
  const storeEvidence = useStore((s) => s.evidence);
  const sources = sourcesProp ?? storeSources;
  const evidence = evidenceProp ?? storeEvidence;
  const factors = [...verdict.decomposition].sort(
    (a, b) => Math.abs(b.contribution) - Math.abs(a.contribution)
  );
  const maxAbs = Math.max(...factors.map((f) => Math.abs(f.contribution)), 1);

  return (
    <Section
      title="Layer 1 · Per-evidence contribution"
      subtitle={`${factors.length} evidence record${factors.length === 1 ? "" : "s"} · sorted by impact`}
      defaultOpen
    >
      <ul className="space-y-2">
        {factors.map((f) => {
          const ev = evidence.find((e) => e.id === f.evidenceId);
          const src = sources[f.sourceId];
          const sign = f.contribution >= 0 ? "+" : "−";
          const widthPct = (Math.abs(f.contribution) / maxAbs) * 100;
          return (
            <li key={f.evidenceId} className="text-[14px]">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="shrink-0 font-mono text-[12px] uppercase tracking-[0.12em] text-foreground/70">
                    {f.claimType}
                  </span>
                  {src && (
                    <SourcePill
                      name={src.name}
                      category={src.category}
                      reliability={src.reliability}
                      isInternal={src.category === "internal"}
                      variant="compact"
                    />
                  )}
                  {ev?.isTransitive && (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <span className="rounded border border-amber-400/30 bg-amber-400/10 px-1 text-[11px] uppercase tracking-wider text-amber-800 dark:text-amber-300">
                          transitive
                        </span>
                      </TooltipTrigger>
                      <TooltipContent>
                        Bridged via {ev.bridgingEntityId}. Weighted at 0.4× to prevent
                        false-attribution propagation (§3.3).
                      </TooltipContent>
                    </Tooltip>
                  )}
                </div>
                <span
                  className={
                    f.contribution >= 0
                      ? "font-mono tabular-nums text-[14px] text-emerald-300"
                      : "font-mono tabular-nums text-[14px] text-red-700 dark:text-red-300"
                  }
                >
                  {sign}
                  {Math.abs(f.contribution).toFixed(1)}
                </span>
              </div>
              <div className="mt-1 flex items-center gap-2">
                <div className="relative h-1 flex-1 overflow-hidden rounded-full bg-foreground/[0.06] dark:bg-black/40">
                  <div
                    className={
                      f.contribution >= 0
                        ? "absolute h-full bg-emerald-400/80"
                        : "absolute h-full bg-red-400/80"
                    }
                    style={{ width: `${widthPct}%`, right: f.contribution >= 0 ? "auto" : 0 }}
                  />
                </div>
                <span className="font-mono tabular-nums text-[12px] text-foreground/70">
                  w {f.weight} · r {f.recencyMultiplier.toFixed(2)}
                </span>
              </div>
              <div className="mt-1 line-clamp-1 text-[13px] text-foreground/70">{f.explanation}</div>
            </li>
          );
        })}
        {factors.length === 0 && (
          <li className="rounded-md border border-dashed border-foreground/10 p-3 text-center text-[13px] text-foreground/70">
            No evidence records yet — verdict starts from base.
          </li>
        )}
      </ul>
    </Section>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Layer 2 — aggregation with independence weighting
// "Twelve sources saying the same thing don't count as twelve signals." (§4.6)

function Layer2Aggregation({ verdict }: { verdict: Verdict }) {
  const { aggregation: a } = verdict;
  const reductionPct =
    Math.abs(a.naiveTotal) > 0
      ? ((Math.abs(a.naiveTotal) - Math.abs(a.weightedTotal)) / Math.abs(a.naiveTotal)) * 100
      : 0;
  const collapsed = a.rawN - a.effectiveN;

  return (
    <Section
      title="Layer 2 · Independence-weighted aggregation"
      subtitle={`${a.dimensions.length} dimension${a.dimensions.length === 1 ? "" : "s"} · ${a.rawN} raw → ${a.effectiveN.toFixed(2)} effective`}
    >
      {/* Naive vs weighted */}
      <div className="grid grid-cols-2 gap-3 mb-4">
        <Stat
          label="Naive total"
          value={fmtSigned(a.naiveTotal)}
          subtle="straight sum of factors"
        />
        <Stat
          label="After independence weighting"
          value={fmtSigned(a.weightedTotal)}
          subtle={
            reductionPct > 1
              ? `−${reductionPct.toFixed(0)}% correlated echo collapsed`
              : "no significant correlation"
          }
          accent={reductionPct > 1}
        />
      </div>

      {/* Dimension breakdown */}
      <ul className="space-y-2">
        {a.dimensions.map((d) => {
          const echoCount = d.factors - 1;
          return (
            <li
              key={d.dimension}
              className="rounded-md border border-foreground/10 bg-foreground/[0.02] p-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[13px] text-foreground">{d.dimension}</span>
                <span
                  className={
                    d.discountedTotal >= 0
                      ? "font-mono tabular-nums text-[14px] text-emerald-300"
                      : "font-mono tabular-nums text-[14px] text-red-700 dark:text-red-300"
                  }
                >
                  {fmtSigned(d.discountedTotal)}
                </span>
              </div>
              <div className="mt-1 flex items-center gap-x-3 gap-y-1 flex-wrap text-[12px] text-foreground/70">
                <span>
                  <span className="font-mono tabular-nums text-foreground/80">{d.factors}</span>{" "}
                  factor{d.factors === 1 ? "" : "s"}
                </span>
                <span className="text-foreground/55">·</span>
                <span>
                  effective N{" "}
                  <span className="font-mono tabular-nums text-foreground/80">
                    {d.effectiveN.toFixed(2)}
                  </span>
                </span>
                {echoCount > 0 && (
                  <>
                    <span className="text-foreground/55">·</span>
                    <span className="text-amber-300/80">
                      {echoCount} echo source{echoCount === 1 ? "" : "s"} discounted
                    </span>
                  </>
                )}
              </div>
            </li>
          );
        })}
        {a.dimensions.length === 0 && (
          <li className="rounded-md border border-dashed border-foreground/10 p-3 text-center text-[13px] text-foreground/70">
            Nothing to aggregate — no evidence yet.
          </li>
        )}
      </ul>

      {collapsed > 0 && (
        <p className="mt-3 rounded-md border border-foreground/5 bg-foreground/[0.02] p-2.5 text-[12px] leading-relaxed text-foreground/70">
          {a.rawN} raw factors collapsed to {a.effectiveN.toFixed(2)} effective observations. The
          aggregator detects correlated sources by{" "}
          <code className="font-mono text-[12px] text-foreground/80">independentDimension</code> and
          discounts redundant contributions at 1.0×, 0.5×, 0.25×, ... so feeds that echo each other
          don't get counted as independent signal.
        </p>
      )}

      {a.disagreement > 0.2 && (
        <p className="mt-2 rounded-md border border-amber-400/20 bg-amber-400/[0.04] p-2.5 text-[12px] leading-relaxed text-amber-800 dark:text-amber-300/90">
          Disagreement coefficient {(a.disagreement * 100).toFixed(0)}% — sources contradict each
          other. Uncertainty interval widened to reflect this.
        </p>
      )}
    </Section>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Layer 3 — assembly into the final 0..100 score

function Layer3Assembly({ verdict }: { verdict: Verdict }) {
  const a = verdict.assembly;
  const ceilingApplied = a.massScannerCeiling !== null;
  return (
    <Section
      title="Layer 3 · Verdict assembly"
      subtitle={`base → evidence → ceiling → final · model ${verdict.modelVersion}`}
    >
      <ul className="space-y-1.5 text-[14px]">
        <AssemblyRow label="Base" value={a.base} note="starting score before evidence applied" />
        <AssemblyRow
          label="Evidence delta"
          value={a.evidenceDelta}
          signed
          note="aggregated factors × mapping coefficient"
        />
        {a.hashVendorConsensusBonus > 0 && (
          <AssemblyRow
            label="Hash AV consensus bonus"
            value={a.hashVendorConsensusBonus}
            signed
            note="strong vendor engine consensus on file hash — reputation weighted higher when enrichment is vendor-only"
            accent="amber"
          />
        )}
        {a.internalObservationBonus > 0 && (
          <AssemblyRow
            label="Internal observation bonus"
            value={a.internalObservationBonus}
            signed
            note="§4.6 — internal observation near-vetoes noise classification"
            accent="emerald"
          />
        )}
        <AssemblyRow
          label="Subtotal"
          value={
            a.base +
            a.evidenceDelta +
            a.hashVendorConsensusBonus +
            a.internalObservationBonus +
            a.cveLinkBonus
          }
          subtotal
        />
        {ceilingApplied && (
          <AssemblyRow
            label="Mass-scanner ceiling"
            value={SCORE_MASS_SCANNER_CEILING}
            note={`§4.6 — confirmed mass-scanner: raw ${a.massScannerCeiling!.toFixed(1)} clamped to ≤${SCORE_MASS_SCANNER_CEILING}`}
            accent="amber"
            clamp
          />
        )}
        <AssemblyRow label="Final score" value={a.finalScore} final />
      </ul>

      <div className="mt-3">
        <Stat
          label="Uncertainty interval"
          value={`${verdict.uncertaintyLow.toFixed(0)} – ${verdict.uncertaintyHigh.toFixed(0)}`}
          subtle={`±${((verdict.uncertaintyHigh - verdict.uncertaintyLow) / 2).toFixed(1)} · narrows with effective N`}
        />
      </div>

      <p className="mt-3 rounded-md border border-foreground/5 bg-foreground/[0.02] p-2.5 text-[12px] leading-relaxed text-foreground/70">
        Every number above is recomputable. Add or supersede evidence and the verdict recomputes
        with full audit trail (§3.2).
      </p>
    </Section>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Helpers

function Section({
  title,
  subtitle,
  defaultOpen,
  children,
}: {
  title: string;
  subtitle: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(!!defaultOpen);
  return (
    <div className="rounded-lg border border-foreground/10 bg-foreground/[0.02]">
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-start justify-between gap-3 px-3 py-2.5 text-left hover:bg-foreground/[0.02]"
      >
        <div>
          <div className="text-[14px] font-medium text-foreground">{title}</div>
          <div className="mt-0.5 text-[12px] text-foreground/70">{subtitle}</div>
        </div>
        <ChevronDown
          className={
            "mt-0.5 h-3.5 w-3.5 shrink-0 text-foreground/70 transition-transform " +
            (open ? "rotate-180" : "")
          }
        />
      </button>
      {open && <div className="px-3 pb-3">{children}</div>}
    </div>
  );
}

function Stat({
  label,
  value,
  subtle,
  accent,
}: {
  label: string;
  value: string;
  subtle?: string;
  accent?: boolean;
}) {
  return (
    <div className="rounded-md border border-foreground/10 bg-foreground/[0.02] p-2.5">
      <div className="text-[11px] uppercase tracking-[0.16em] text-foreground/70">{label}</div>
      <div
        className={
          "mt-1 font-mono tabular-nums text-[16px] leading-none " +
          (accent ? "text-amber-800 dark:text-amber-300" : "text-foreground")
        }
      >
        {value}
      </div>
      {subtle && <div className="mt-1 text-[12px] text-foreground/70">{subtle}</div>}
    </div>
  );
}

function AssemblyRow({
  label,
  value,
  note,
  signed,
  subtotal,
  final,
  accent,
  clamp,
}: {
  label: string;
  value: number;
  note?: string;
  signed?: boolean;
  subtotal?: boolean;
  final?: boolean;
  accent?: "emerald" | "amber";
  clamp?: boolean;
}) {
  const display = signed ? fmtSigned(value) : value.toFixed(1);
  const valueCls = final
    ? "text-[14px] font-semibold text-foreground"
    : subtotal
    ? "text-[14px] text-foreground"
    : accent === "emerald"
    ? "text-[14px] text-emerald-300"
    : accent === "amber"
    ? "text-[14px] text-amber-800 dark:text-amber-300"
    : "text-[14px] text-foreground/80";
  return (
    <li
      className={
        "flex items-baseline justify-between gap-3 " +
        (subtotal || final ? "border-t border-foreground/10 pt-1.5 mt-1.5" : "")
      }
    >
      <div className="min-w-0">
        <span
          className={
            final
              ? "text-[14px] font-medium text-foreground"
              : subtotal
              ? "text-[13px] uppercase tracking-widest text-foreground/70"
              : "text-[13px] text-foreground/80"
          }
        >
          {label}
        </span>
        {note && <div className="text-[12px] text-foreground/70">{note}</div>}
      </div>
      <span className={"font-mono tabular-nums " + valueCls}>
        {clamp ? `≤ ${value.toFixed(1)}` : display}
      </span>
    </li>
  );
}

function fmtSigned(n: number): string {
  const sign = n >= 0 ? "+" : "−";
  return `${sign}${Math.abs(n).toFixed(1)}`;
}
