"use client";

import Link from "next/link";
import { ArrowUpRight, Plus, Trash2 } from "lucide-react";
import { DispositionOutcomesChart } from "@/components/dashboard/disposition-outcomes-chart";
import { RankedBarChart } from "@/components/dashboard/ranked-bar-chart";
import { TypeMixChart } from "@/components/dashboard/type-mix-chart";
import { APP_META_LABEL } from "@/components/dashboard/dashboard-typography";
import { ScoreChip } from "@/components/design-system";
import { EntityLink } from "@/components/shell/entity-overlay";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Textarea } from "@/components/ui/textarea";
import {
  ANALYST_CHART_KIND_LABEL,
  ANALYST_ENTITY_KIND_LABEL,
  collectEntityShortcutIds,
  entityHrefForAnalyst,
  newAnalystId,
  type AnalystAttribute,
  type AnalystChartKind,
  type AnalystNode,
  type AnalystWorkspace,
} from "@/lib/analyst-workspace";
import { computeIndicatorVerdict, verdictChipPropsForIndicator } from "@/lib/indicator-verdict";
import { useStore, useSourcesMap } from "@/lib/store";
import type { DayOutcome } from "@/components/dashboard/disposition-outcomes-chart";
import type { Disposition, Indicator, IndicatorType } from "@/lib/types";

const EMPTY_TYPE_MIX: Record<IndicatorType, number> = {
  ip: 0,
  domain: 0,
  url: 0,
  hash_sha256: 0,
  hash_md5: 0,
  email: 0,
};

function typeMixFor(indicators: Indicator[]): Record<IndicatorType, number> {
  const mix = { ...EMPTY_TYPE_MIX };
  for (const indicator of indicators) mix[indicator.type] += 1;
  return mix;
}

function dispositionSeriesFor(
  indicatorIds: string[],
  dispositions: Disposition[],
  windowDays: 7
): DayOutcome[] {
  const idSet = new Set(indicatorIds);
  const cutoff = Date.now() - windowDays * 86400000;
  const buckets: DayOutcome[] = Array.from({ length: windowDays }, () => ({
    blocked: 0,
    bypassed: 0,
    falsePositive: 0,
    noEncounter: 0,
  }));

  for (const disposition of dispositions) {
    if (!idSet.has(disposition.indicatorId)) continue;
    const stamp = disposition.lastEncounterAt ?? disposition.deployedAt;
    const at = new Date(stamp).getTime();
    if (Number.isNaN(at) || at < cutoff) continue;
    const dayIndex = Math.min(
      windowDays - 1,
      Math.max(0, Math.floor((at - cutoff) / 86400000))
    );
    const bucket = buckets[dayIndex];
    if (disposition.outcome === "blocked") bucket.blocked += 1;
    else if (disposition.outcome === "bypassed") bucket.bypassed += 1;
    else if (disposition.outcome === "false_positive") bucket.falsePositive += 1;
    else if (disposition.outcome === "no_encounter") bucket.noEncounter += 1;
  }
  return buckets;
}

export function AnalystNodeEditor({
  workspace,
  node,
  onChange,
  onRename,
}: {
  workspace: AnalystWorkspace;
  node: AnalystNode;
  onChange: (patch: Partial<AnalystNode>) => void;
  onRename: (name: string) => void;
}) {
  const indicators = useStore((s) => s.indicators);
  const evidence = useStore((s) => s.evidence);
  const dispositions = useStore((s) => s.dispositions);
  const sources = useSourcesMap();

  const pinnedIndicators = collectEntityShortcutIds(workspace, "indicator")
    .map((id) => indicators.find((indicator) => indicator.id === id))
    .filter((indicator): indicator is Indicator => Boolean(indicator));

  return (
    <div className={node.kind === "note" ? "flex min-h-0 flex-1 flex-col gap-2" : "space-y-4"}>
      <Input
        value={node.name}
        onChange={(e) => onRename(e.target.value)}
        className="h-8 shrink-0 border-0 bg-transparent px-0 text-[15px] font-medium tracking-tight focus-visible:ring-0"
        aria-label="Name"
      />

      {node.kind === "folder" && (
        <p className="text-[13px] text-foreground/70">
          Folder — use the explorer to nest notes, attributes, charts, and saved entities here.
        </p>
      )}

      {node.kind === "note" && (
        <Textarea
          value={node.body ?? ""}
          onChange={(e) => onChange({ body: e.target.value })}
          placeholder="Working notes, hypotheses, open questions…"
          className="min-h-0 flex-1 resize-none rounded-none border-0 bg-transparent p-0 text-[13px] leading-relaxed text-foreground shadow-none focus-visible:ring-0"
        />
      )}

      {node.kind === "attributes" && (
        <AttributesEditor
          attributes={node.attributes ?? []}
          onChange={(attributes) => onChange({ attributes })}
        />
      )}

      {node.kind === "entity" && node.entity && (
        <div className="space-y-3 rounded-xl border border-foreground/[0.08] bg-gradient-to-b from-foreground/[0.03] to-transparent p-4">
          <div className={APP_META_LABEL}>
            {ANALYST_ENTITY_KIND_LABEL[node.entity.entityKind]}
          </div>
          <div className="font-mono text-[15px] text-foreground">{node.entity.label}</div>
          {node.entity.entityKind === "indicator" ? (
            <EntityLink
              kind="indicator"
              id={node.entity.entityId}
              className="inline-flex items-center gap-1 text-[13px] text-foreground/70 hover:text-foreground hover:underline"
            >
              Open indicator
              <ArrowUpRight className="h-3 w-3" />
            </EntityLink>
          ) : (
            <Link
              href={entityHrefForAnalyst(node.entity)}
              className="inline-flex items-center gap-1 text-[13px] text-foreground/70 hover:text-foreground hover:underline"
            >
              Open in app
              <ArrowUpRight className="h-3 w-3" />
            </Link>
          )}
          {node.entity.entityKind === "indicator" && (
            <IndicatorScorePreview indicatorId={node.entity.entityId} />
          )}
        </div>
      )}

      {node.kind === "chart" && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <SegmentedControl
              aria-label="Chart kind"
              value={node.chartKind ?? "type_mix"}
              onChange={(chartKind) => onChange({ chartKind })}
              options={(Object.keys(ANALYST_CHART_KIND_LABEL) as AnalystChartKind[]).map(
                (kind) => ({
                  value: kind,
                  label: ANALYST_CHART_KIND_LABEL[kind],
                })
              )}
            />
            <SegmentedControl
              aria-label="Chart scope"
              value={node.chartScope ?? "pinned"}
              onChange={(chartScope) => onChange({ chartScope })}
              options={[
                { value: "pinned" as const, label: "Directory indicators" },
                { value: "inventory" as const, label: "Full inventory" },
              ]}
            />
          </div>
          <ChartBody
            chartKind={node.chartKind ?? "type_mix"}
            indicators={node.chartScope === "inventory" ? indicators : pinnedIndicators}
            evidence={evidence}
            dispositions={dispositions}
            sources={sources}
          />
        </div>
      )}
    </div>
  );
}

function IndicatorScorePreview({ indicatorId }: { indicatorId: string }) {
  const indicator = useStore((s) => s.indicators.find((row) => row.id === indicatorId));
  const evidence = useStore((s) => s.evidence);
  const sources = useSourcesMap();
  if (!indicator) {
    return <p className="text-[13px] text-foreground/65">Indicator not in this tenant inventory.</p>;
  }
  const ev = evidence.filter(
    (row) => row.subjectKind === "indicator" && row.subjectId === indicator.id
  );
  const verdict = computeIndicatorVerdict(indicator, ev, sources);
  return (
    <div className="flex items-center gap-2">
      <ScoreChip {...verdictChipPropsForIndicator(indicator, verdict, ev)} variant="compact" />
      <span className="text-[12px] capitalize text-foreground/65">
        {indicator.activityClass.replace(/_/g, " ")}
      </span>
    </div>
  );
}

function AttributesEditor({
  attributes,
  onChange,
}: {
  attributes: AnalystAttribute[];
  onChange: (attributes: AnalystAttribute[]) => void;
}) {
  return (
    <div className="space-y-2">
      {attributes.map((row) => (
        <div key={row.id} className="flex gap-2">
          <Input
            value={row.key}
            onChange={(e) =>
              onChange(
                attributes.map((item) =>
                  item.id === row.id ? { ...item, key: e.target.value } : item
                )
              )
            }
            placeholder="Attribute"
            className="h-8 text-[13px]"
          />
          <Input
            value={row.value}
            onChange={(e) =>
              onChange(
                attributes.map((item) =>
                  item.id === row.id ? { ...item, value: e.target.value } : item
                )
              )
            }
            placeholder="Value"
            className="h-8 text-[13px]"
          />
          <button
            type="button"
            onClick={() => onChange(attributes.filter((item) => item.id !== row.id))}
            className="rounded-md p-1.5 text-foreground/65 hover:bg-foreground/[0.06] hover:text-foreground"
            aria-label="Remove attribute"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="gap-1.5"
        onClick={() =>
          onChange([
            ...attributes,
            { id: newAnalystId("attr"), key: "", value: "" },
          ])
        }
      >
        <Plus className="h-3.5 w-3.5" />
        Add attribute
      </Button>
    </div>
  );
}

function ChartBody({
  chartKind,
  indicators,
  evidence,
  dispositions,
  sources,
}: {
  chartKind: AnalystChartKind;
  indicators: Indicator[];
  evidence: ReturnType<typeof useStore.getState>["evidence"];
  dispositions: Disposition[];
  sources: Record<string, import("@/lib/types").Source>;
}) {
  if (indicators.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-foreground/15 bg-foreground/[0.02] px-3 py-6 text-center text-[13px] text-foreground/65">
        No indicators in scope. Add indicators to IRE (Inbox) or switch to full inventory.
      </p>
    );
  }

  if (chartKind === "type_mix") {
    return <TypeMixChart mix={typeMixFor(indicators)} title="Type mix" windowDays={7} />;
  }

  if (chartKind === "disposition") {
    return (
      <DispositionOutcomesChart
        windowDays={7}
        data={dispositionSeriesFor(
          indicators.map((indicator) => indicator.id),
          dispositions,
          7
        )}
        bypassCauses={[]}
      />
    );
  }

  const rows = indicators
    .map((indicator) => {
      const ev = evidence.filter(
        (row) => row.subjectKind === "indicator" && row.subjectId === indicator.id
      );
      const verdict = computeIndicatorVerdict(indicator, ev, sources);
      return {
        id: indicator.id,
        label:
          indicator.value.length > 28 ? `${indicator.value.slice(0, 28)}…` : indicator.value,
        count: Math.round(verdict.score),
      };
    })
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);

  return (
    <RankedBarChart
      title="Score ranks"
      rows={rows}
      emptyMessage="No scored indicators in scope."
      windowDays={7}
    />
  );
}
