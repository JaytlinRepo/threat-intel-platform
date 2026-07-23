"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import type { ScoringParams } from "@/lib/scoring-params";
import type { Verdict } from "@/lib/types";

// A representative slice spanning the scoring dimensions — base evidence weight,
// external scope, per-source multipliers (VT + AbuseIPDB), cross-source consensus,
// and noise handling — so the panel reflects the multi-signal model rather than
// reading VT-only. The FULL pinned set (all of ScoringParams) is what re-derives
// the score; this is just the human-legible summary.
const HIGHLIGHT_KEYS: (keyof ScoringParams)[] = [
  "evidenceCoefficient",
  "ipExternalCoefficient",
  "vtStrongMaliciousRatio",
  "abuseipdb100Multiplier",
  "unanimousMaliciousAgreementBoost",
  "massScannerCeiling",
];

/**
 * Compact reproducibility chrome — model version + pinned scoring multipliers.
 * Shows the pin point; analysts re-derive via computeVerdict(..., { params }).
 */
export function LookupReproducibility({ verdict }: { verdict: Verdict }) {
  const [open, setOpen] = useState(false);
  const params = verdict.scoringParams;

  return (
    <div className="mt-2 text-[12px] text-foreground/65">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="inline-flex items-center gap-1 text-foreground/70 transition-colors hover:text-foreground"
        aria-expanded={open}
      >
        <span>Pinned scoring params</span>
        <ChevronDown
          className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>
      {open && params && (
        <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 rounded-lg border border-foreground/[0.08] bg-foreground/[0.02] px-3 py-2 font-mono text-[11px] text-foreground/75 sm:grid-cols-3">
          {HIGHLIGHT_KEYS.map((key) => {
            const value = params[key];
            if (value === undefined) return null;
            return (
              <div key={key} className="flex justify-between gap-2">
                <dt className="truncate text-foreground/50">{key}</dt>
                <dd>{value}</dd>
              </div>
            );
          })}
          <p className="col-span-full mt-1 text-[10px] leading-snug text-foreground/40">
            Representative of {Object.keys(params).length} pinned multipliers weighing
            every source — the full set re-derives this score.
          </p>
        </dl>
      )}
      {open && !params && (
        <p className="mt-1.5 text-[12px] text-foreground/55">
          No pinned params on this verdict — re-run enrichment to capture them.
        </p>
      )}
    </div>
  );
}
