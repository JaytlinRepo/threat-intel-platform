import {
  activityFilterLabel,
  scoreFilterLabel,
  scoreMaxFilterLabel,
  sourceFilterLabel,
  stateFilterLabel,
  typeFilterLabel,
  windowFilterLabel,
} from "@/lib/search-narrative";
import type { StructuredQuery } from "@/lib/search-query";
import type { ActivityClass, IndicatorState, IndicatorType, SourceCategory } from "@/lib/types";
import { X } from "lucide-react";

export function WorkbenchQueryPills({
  query,
  onClearText,
  onToggleType,
  onToggleActivity,
  onToggleSource,
  onClearInternal,
  onClearMass,
  onClearScore,
  onToggleState,
  onClearWindow,
}: {
  query: StructuredQuery;
  onClearText: () => void;
  onToggleType: (t: IndicatorType) => void;
  onToggleActivity: (a: ActivityClass) => void;
  onToggleSource: (c: SourceCategory) => void;
  onClearInternal: () => void;
  onClearMass: () => void;
  onClearScore: () => void;
  onToggleState: (st: IndicatorState) => void;
  onClearWindow: () => void;
}) {
  const pills: React.ReactNode[] = [];

  const Pill = ({ label, onRemove }: { label: string; onRemove: () => void }) => (
    <button
      onClick={onRemove}
      className="inline-flex items-center gap-1 rounded-full border border-foreground/15 bg-foreground/[0.03] px-2 py-0.5 text-[12px] text-foreground hover:border-foreground/30"
    >
      {label}
      <X className="h-2.5 w-2.5 text-foreground/70" />
    </button>
  );

  if (query.text) pills.push(<Pill key="text" label={`“${query.text}”`} onRemove={onClearText} />);
  for (const t of query.types)
    pills.push(<Pill key={`t-${t}`} label={typeFilterLabel(t)} onRemove={() => onToggleType(t)} />);
  for (const a of query.activities)
    pills.push(
      <Pill key={`a-${a}`} label={activityFilterLabel(a)} onRemove={() => onToggleActivity(a)} />
    );
  for (const c of query.sourceCategories)
    pills.push(
      <Pill key={`s-${c}`} label={sourceFilterLabel(c)} onRemove={() => onToggleSource(c)} />
    );
  if (query.internalOnly)
    pills.push(<Pill key="i" label="In your environment" onRemove={onClearInternal} />);
  if (query.massScanner !== undefined)
    pills.push(
      <Pill
        key="m"
        label={query.massScanner ? "Mass scanners" : "No mass scanners"}
        onRemove={onClearMass}
      />
    );
  for (const st of query.states)
    pills.push(
      <Pill key={`st-${st}`} label={stateFilterLabel(st)} onRemove={() => onToggleState(st)} />
    );
  if (query.scoreMin !== undefined)
    pills.push(<Pill key="sc" label={scoreFilterLabel(query.scoreMin)} onRemove={onClearScore} />);
  if (query.scoreMax !== undefined)
    pills.push(
      <Pill key="scmax" label={scoreMaxFilterLabel(query.scoreMax)} onRemove={onClearScore} />
    );
  if (query.observedWithinDays !== undefined)
    pills.push(
      <Pill
        key="w"
        label={windowFilterLabel(query.observedWithinDays)}
        onRemove={onClearWindow}
      />
    );

  return <>{pills}</>;
}

export function workbenchResultStem(urlQ: string): string {
  if (!urlQ) return "search-results";
  const slug = urlQ
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return slug ? `search-${slug}` : "search-results";
}
