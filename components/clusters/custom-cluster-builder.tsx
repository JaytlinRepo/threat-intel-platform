"use client";

import { useMemo, useState } from "react";
import { useStore, useSourcesMap } from "@/lib/store";
import {
  CLUSTER_DIMENSION_OPTIONS,
  dimensionLabel,
  previewClusterDefinition,
  validateClusterDefinition,
} from "@/lib/custom-clusters";
import type { ClusterDimension } from "@/lib/types";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { TooltipInfo } from "@/components/ui/tooltip-info";
import { Layers, Plus, SlidersHorizontal, Trash2, X } from "lucide-react";

const DIMENSION_GROUPS = [
  "Attribution",
  "Behavior",
  "Infrastructure",
  "Evidence",
  "Time",
] as const;

export function CustomClusterBuilder() {
  const indicators = useStore((s) => s.indicators);
  const evidence = useStore((s) => s.evidence);
  const sources = useSourcesMap();
  const clusterDefinitions = useStore((s) => s.clusterDefinitions);
  const addClusterDefinition = useStore((s) => s.addClusterDefinition);
  const removeClusterDefinition = useStore((s) => s.removeClusterDefinition);
  const currentUserId = useStore((s) => s.currentUserId);

  const [expanded, setExpanded] = useState(false);
  const [name, setName] = useState("");
  const [dimensions, setDimensions] = useState<ClusterDimension[]>([]);
  const [minMembers, setMinMembers] = useState(2);
  const [addDim, setAddDim] = useState<string>("");

  const preview = useMemo(
    () => previewClusterDefinition({ dimensions, minMembers }, indicators, evidence, sources),
    [dimensions, minMembers, indicators, evidence, sources]
  );

  const validationError = validateClusterDefinition({ name, dimensions });
  const canSave = !validationError && name.trim().length > 0;

  const availableOptions = CLUSTER_DIMENSION_OPTIONS.filter(
    (o) => !dimensions.includes(o.value)
  );

  function addDimension(value: ClusterDimension) {
    if (dimensions.includes(value)) return;
    setDimensions((d) => [...d, value]);
    setAddDim("");
  }

  function removeDimension(value: ClusterDimension) {
    setDimensions((d) => d.filter((x) => x !== value));
  }

  function handleSave() {
    if (!canSave) return;
    addClusterDefinition({
      id: `cd_${Date.now()}`,
      name: name.trim(),
      dimensions: [...dimensions],
      minMembers,
      createdBy: currentUserId,
      createdAt: new Date().toISOString(),
    });
    setName("");
    setDimensions([]);
    setMinMembers(2);
    setExpanded(false);
  }

  return (
    <section className="rounded-xl border border-foreground/[0.06] bg-foreground/[0.02]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-foreground/10 px-4 py-3">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="h-4 w-4 text-foreground/70" />
          <div className="flex items-center gap-2">
            <h3 className="text-[14px] font-medium text-foreground">Your cluster rules</h3>
            <TooltipInfo>
              Combine dimensions analysts care about — clusters need shared patterns and activity,
              not indicator type alone.
            </TooltipInfo>
          </div>
        </div>
        {!expanded && (
          <button
            onClick={() => setExpanded(true)}
            className="inline-flex items-center gap-1.5 rounded-full border border-foreground/30 px-3 py-1 text-[13px] text-foreground hover:border-foreground/60"
          >
            <Plus className="h-3.5 w-3.5" />
            New rule
          </button>
        )}
      </div>

      {expanded && (
        <div className="space-y-4 border-b border-foreground/10 px-4 py-4">
          <div className="grid gap-3 md:grid-cols-2">
            <div className="space-y-1.5">
              <label className="text-[12px] uppercase tracking-widest text-foreground/55">
                Rule name
              </label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. FIN7 credential harvest + internal hit"
                className="h-9 text-[13px]"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-[12px] uppercase tracking-widest text-foreground/55">
                Minimum members
              </label>
              <Select
                value={String(minMembers)}
                onValueChange={(v) => setMinMembers(Number(v))}
              >
                <SelectTrigger className="h-9 text-[13px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {[2, 3, 4, 5].map((n) => (
                    <SelectItem key={n} value={String(n)}>
                      {n} indicators
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-[12px] uppercase tracking-widest text-foreground/55">
              Dimensions (AND-combined)
            </label>
            <div className="flex flex-wrap gap-2">
              {dimensions.map((d) => (
                <span
                  key={d}
                  className="inline-flex items-center gap-1 rounded-full border border-foreground/15 bg-foreground/[0.04] dark:bg-black/20 px-2.5 py-1 text-[12px] text-foreground"
                >
                  {dimensionLabel(d)}
                  <button
                    type="button"
                    onClick={() => removeDimension(d)}
                    className="text-foreground/65 hover:text-foreground"
                    aria-label={`Remove ${dimensionLabel(d)}`}
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
              {dimensions.length === 0 && (
                <span className="text-[13px] text-foreground/65">
                  Add at least one grouping dimension below.
                </span>
              )}
            </div>
            {availableOptions.length > 0 && (
              <Select
                value={addDim}
                onValueChange={(v) => addDimension(v as ClusterDimension)}
              >
                <SelectTrigger className="h-9 max-w-md text-[13px]">
                  <SelectValue placeholder="Add dimension…" />
                </SelectTrigger>
                <SelectContent>
                  {DIMENSION_GROUPS.map((group) => {
                    const opts = availableOptions.filter((o) => o.group === group);
                    if (opts.length === 0) return null;
                    return (
                      <SelectGroup key={group}>
                        <div className="px-2 py-1.5 text-[11px] font-medium uppercase tracking-widest text-foreground/65">
                          {group}
                        </div>
                        {opts.map((o) => (
                          <SelectItem key={o.value} value={o.value}>
                            <span className="font-medium">{o.label}</span>
                            <span className="ml-2 text-foreground/55">— {o.description}</span>
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    );
                  })}
                </SelectContent>
              </Select>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-foreground/10 bg-foreground/[0.04] dark:bg-black/20 px-3 py-2.5">
            <div className="text-[13px] text-foreground/70">
              Preview on current tenant data:{" "}
              <span className="font-mono tabular-nums text-foreground">
                {preview.clusterCount}
              </span>{" "}
              cluster{preview.clusterCount === 1 ? "" : "s"} ·{" "}
              <span className="font-mono tabular-nums text-foreground">
                {preview.indicatorCount}
              </span>{" "}
              indicator{preview.indicatorCount === 1 ? "" : "s"}
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => {
                  setExpanded(false);
                  setName("");
                  setDimensions([]);
                  setMinMembers(2);
                }}
                className="text-[12px] text-foreground/70 hover:text-foreground"
              >
                Cancel
              </button>
              <button
                onClick={handleSave}
                disabled={!canSave}
                className="rounded-full border border-foreground/30 px-3 py-1 text-[12px] text-foreground hover:border-foreground/60 disabled:opacity-40"
                title={validationError ?? undefined}
              >
                Save rule
              </button>
            </div>
          </div>
          {validationError && dimensions.length > 0 && (
            <p className="text-[12px] text-amber-800 dark:text-amber-300/90">{validationError}</p>
          )}
        </div>
      )}

      <ul className="divide-y divide-foreground/[0.06]">
        {clusterDefinitions.length === 0 && !expanded && (
          <li className="px-4 py-6 text-center text-[13px] text-foreground/55">
            No custom rules yet. Create one to cluster indicators by the combinations you track.
          </li>
        )}
        {clusterDefinitions.map((def) => (
          <li key={def.id} className="flex flex-wrap items-start justify-between gap-3 px-4 py-3">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <Layers className="h-3.5 w-3.5 shrink-0 text-sky-300/80" />
                <span className="text-[14px] font-medium text-foreground">{def.name}</span>
              </div>
              <p className="mt-1 text-[12px] text-foreground/60">
                {def.dimensions.map((d) => dimensionLabel(d)).join(" + ")} · min{" "}
                {def.minMembers}
              </p>
              {def.description && (
                <p className="mt-1 text-[12px] text-foreground/65">{def.description}</p>
              )}
            </div>
            <button
              onClick={() => removeClusterDefinition(def.id)}
              className="shrink-0 rounded-md p-1.5 text-foreground/65 hover:bg-foreground/[0.04] hover:text-foreground"
              title="Remove rule"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
