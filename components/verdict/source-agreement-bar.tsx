// SourceAgreementBar — "4 of 7 sources agree this is bad" as a one-line
// visual on the indicator detail panel. Real judgment signal — disagreement
// among sources is one of the most useful inputs an analyst can have.
//
// Operates on tenant-scoped evidence. Source reliability is per-tenant; this
// component reads names + reliability but never aggregates across tenants.

import type { SourceAgreement } from "@/lib/source-agreement";
import { cn } from "@/lib/utils";

export interface SourceAgreementBarProps {
  agreement: SourceAgreement;
}

export function SourceAgreementBar({ agreement }: SourceAgreementBarProps) {
  if (agreement.total === 0) return null;

  const { supporting, contradicting, neutral, total } = agreement;
  const supportPct = (supporting / total) * 100;
  const contraPct = (contradicting / total) * 100;
  const neutralPct = (neutral / total) * 100;

  // Headline read — agreement is the loudest signal an analyst wants.
  const headline = contradicting > 0
    ? `${supporting} of ${total} sources agree · ${contradicting} disagree`
    : `${supporting} of ${total} sources agree`;

  return (
    <div className="rounded-md border border-white/10 bg-white/[0.02] p-3">
      <div className="flex items-baseline justify-between gap-2">
        <div className="text-[13px] text-[#D6D8D8]/85">{headline}</div>
        {contradicting > 0 && (
          <span className="text-[11px] uppercase tracking-widest text-amber-300">
            Contradiction
          </span>
        )}
      </div>
      <div className="mt-2 flex h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
        <div className="h-full bg-emerald-400/70" style={{ width: `${supportPct}%` }} />
        <div className="h-full bg-amber-400/70" style={{ width: `${contraPct}%` }} />
        <div className="h-full bg-[#D6D8D8]/25" style={{ width: `${neutralPct}%` }} />
      </div>
      {(agreement.supportingNames.length > 0 || agreement.contradictingNames.length > 0) && (
        <div className="mt-2 space-y-1 text-[12px] text-[#D6D8D8]/70">
          {agreement.supportingNames.length > 0 && (
            <NameRow label="Supporting" names={agreement.supportingNames} tone="emerald" />
          )}
          {agreement.contradictingNames.length > 0 && (
            <NameRow label="Contradicting" names={agreement.contradictingNames} tone="amber" />
          )}
        </div>
      )}
    </div>
  );
}

function NameRow({
  label,
  names,
  tone,
}: {
  label: string;
  names: string[];
  tone: "emerald" | "amber";
}) {
  const labelColour = tone === "emerald" ? "text-emerald-300/85" : "text-amber-300/85";
  return (
    <div className="flex flex-wrap items-baseline gap-x-2">
      <span className={cn("text-[11px] uppercase tracking-widest", labelColour)}>{label}</span>
      <span className="text-[#D6D8D8]/75">{names.slice(0, 3).join(", ")}</span>
      {names.length > 3 && (
        <span className="text-[#D6D8D8]/45">+{names.length - 3} more</span>
      )}
    </div>
  );
}
