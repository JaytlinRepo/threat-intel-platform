// SourceAgreementBar — per-source agree / contradict verdicts. Each source is
// classified by the strength view (weight = reliability × confidence), so a weak
// minority is tagged "(weak)" and absence-of-data (AbuseIPDB 0% / no reports)
// reads "No signal", not a clean vote. No interpretive headline — just the tally
// and the verdicts.

import {
  sourceAgreementHasContradiction,
  type SourceAgreement,
  type SourceStance,
} from "@/lib/source-agreement";
import { cn } from "@/lib/utils";

export interface SourceAgreementBarProps {
  agreement: SourceAgreement;
}

export function SourceAgreementBar({ agreement }: SourceAgreementBarProps) {
  if (agreement.total === 0) return null;

  const { maliciousWeight, benignWeight, stances } = agreement;
  // Only directional sources are shown — a source with no signal (neutral /
  // absence of data, e.g. AbuseIPDB with zero reports) is omitted entirely.
  const malicious = stances.filter((s) => s.direction === "malicious");
  const notMalicious = stances.filter((s) => s.direction === "not_malicious");
  const directionalCount = malicious.length + notMalicious.length;

  const directional = maliciousWeight + benignWeight;
  const malPct = directional > 0 ? (maliciousWeight / directional) * 100 : 0;
  const benPct = directional > 0 ? (benignWeight / directional) * 100 : 0;
  const contradiction = sourceAgreementHasContradiction(agreement);

  return (
    <div className="rounded-md border border-foreground/10 bg-foreground/[0.02] p-3">
      <div className="flex items-baseline justify-between gap-2">
        <div className="text-[13px] text-foreground/85">
          {directionalCount > 0
            ? [
                malicious.length > 0 && `${malicious.length} agree`,
                notMalicious.length > 0 && `${notMalicious.length} contradict`,
              ]
                .filter(Boolean)
                .join(" · ")
            : "No directional signal"}
        </div>
        {contradiction && (
          <span className="text-[11px] uppercase tracking-widest text-amber-800 dark:text-amber-300">
            Contradiction
          </span>
        )}
      </div>
      {directionalCount > 0 && (
        <>
          <div className="mt-2 flex h-1.5 overflow-hidden rounded-full bg-foreground/[0.06] dark:bg-black/40">
            <div className="h-full bg-rose-400/70" style={{ width: `${malPct}%` }} />
            <div className="h-full bg-emerald-400/70" style={{ width: `${benPct}%` }} />
          </div>
          <div className="mt-2 space-y-1 text-[12px] text-foreground/70">
            {malicious.length > 0 && (
              <StanceRow label="Agree" stances={malicious} tone="malicious" />
            )}
            {notMalicious.length > 0 && (
              <StanceRow label="Contradict" stances={notMalicious} tone="clean" />
            )}
          </div>
        </>
      )}
    </div>
  );
}

function StanceRow({
  label,
  stances,
  tone,
}: {
  label: string;
  stances: SourceStance[];
  tone: "malicious" | "clean" | "neutral";
}) {
  const labelColour =
    tone === "malicious"
      ? "text-rose-700 dark:text-rose-300/85"
      : tone === "clean"
        ? "text-emerald-300/85"
        : "text-foreground/65";
  const shown = stances.slice(0, 3);
  return (
    <div className="flex flex-wrap items-baseline gap-x-2">
      <span className={cn("text-[11px] uppercase tracking-widest", labelColour)}>{label}</span>
      <span className="text-foreground/75">
        {shown.map((s, i) => (
          <span key={s.sourceId}>
            {i > 0 && ", "}
            {s.name}
            {tone !== "neutral" && !s.strong && (
              <span className="text-foreground/65"> (weak)</span>
            )}
          </span>
        ))}
        {stances.length > 3 && (
          <span className="text-foreground/55"> +{stances.length - 3} more</span>
        )}
      </span>
    </div>
  );
}
