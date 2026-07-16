// SourceAgreementBar — how many sources flag malicious vs say not malicious.
// Directions are relative to a malicious claim, not the platform score.

import {
  formatSourceAgreementHeadline,
  sourceAgreementHasContradiction,
  type SourceAgreement,
} from "@/lib/source-agreement";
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
  const contradiction = sourceAgreementHasContradiction(agreement);

  return (
    <div className="rounded-md border border-foreground/10 bg-foreground/[0.02] p-3">
      <div className="flex items-baseline justify-between gap-2">
        <div className="text-[13px] text-foreground/85">
          {formatSourceAgreementHeadline(agreement)}
        </div>
        {contradiction && (
          <span className="text-[11px] uppercase tracking-widest text-amber-800 dark:text-amber-300">
            Contradiction
          </span>
        )}
      </div>
      <div className="mt-2 flex h-1.5 overflow-hidden rounded-full bg-foreground/[0.06] dark:bg-black/40">
        <div className="h-full bg-rose-400/70" style={{ width: `${supportPct}%` }} />
        <div className="h-full bg-emerald-400/70" style={{ width: `${contraPct}%` }} />
        <div className="h-full bg-primary/25" style={{ width: `${neutralPct}%` }} />
      </div>
      {(agreement.supportingNames.length > 0 ||
        agreement.contradictingNames.length > 0 ||
        agreement.neutralNames.length > 0) && (
        <div className="mt-2 space-y-1 text-[12px] text-foreground/70">
          {agreement.supportingNames.length > 0 && (
            <NameRow label="Malicious" names={agreement.supportingNames} tone="malicious" />
          )}
          {agreement.contradictingNames.length > 0 && (
            <NameRow
              label="Not malicious"
              names={agreement.contradictingNames}
              tone="clean"
            />
          )}
          {agreement.neutralNames.length > 0 && (
            <NameRow label="Neutral" names={agreement.neutralNames} tone="neutral" />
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
  tone: "malicious" | "clean" | "neutral";
}) {
  const labelColour =
    tone === "malicious"
      ? "text-rose-700 dark:text-rose-300/85"
      : tone === "clean"
        ? "text-emerald-300/85"
        : "text-foreground/65";
  return (
    <div className="flex flex-wrap items-baseline gap-x-2">
      <span className={cn("text-[11px] uppercase tracking-widest", labelColour)}>{label}</span>
      <span className="text-foreground/75">{names.slice(0, 3).join(", ")}</span>
      {names.length > 3 && (
        <span className="text-foreground/55">+{names.length - 3} more</span>
      )}
    </div>
  );
}
