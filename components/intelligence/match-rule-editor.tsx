"use client";

// Match-rule editor — admin-facing UI to author / edit the declarative DSL
// that decides which indicators answer this requirement. Phase 3 of the IR
// match work (Phase 1+2 shipped engine + read-only display).
//
// All condition kinds describe INTRINSIC properties of the indicator. The
// editor never offers operational fields (internal_observed etc.) — that
// rule is enforced by the IRCondition union in types.ts.

import { useMemo, useState } from "react";
import type {
  ActivityClass,
  IRCondition,
  IRMatchRule,
  IndicatorType,
  ThreatGroup,
} from "@/lib/types";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { lookupTechnique } from "@/lib/mitre";
import { Plus, Trash2 } from "lucide-react";

const CONDITION_KINDS: Array<{ kind: IRCondition["kind"]; label: string }> = [
  { kind: "threat_group_in", label: "Threat actor" },
  { kind: "activity_class_in", label: "Activity class" },
  { kind: "technique_in", label: "ATT&CK technique" },
  { kind: "tag_in", label: "Tag" },
  { kind: "indicator_type_in", label: "Indicator type" },
  { kind: "cve_linked", label: "CVE linked" },
  { kind: "kev_linked", label: "CISA KEV linked" },
];

const INDICATOR_TYPES: IndicatorType[] = ["ip", "domain", "url", "hash_sha256", "hash_md5", "email"];
const ACTIVITY_CLASSES: ActivityClass[] = [
  "c2",
  "scanning",
  "phishing_infrastructure",
  "exploit_kit",
  "credential_harvesting",
  "malware_distribution",
  "lateral_movement",
  "exfiltration",
  "ddos",
  "unknown",
];

export interface MatchRuleEditorProps {
  initial: IRMatchRule | undefined;
  threatGroups: ThreatGroup[];
  onSave: (rule: IRMatchRule) => void;
  onCancel: () => void;
}

export function MatchRuleEditor({
  initial,
  threatGroups,
  onSave,
  onCancel,
}: MatchRuleEditorProps) {
  const [combinator, setCombinator] = useState<"AND" | "OR">(initial?.combinator ?? "OR");
  const [conditions, setConditions] = useState<IRCondition[]>(initial?.conditions ?? []);

  const canSave = conditions.length > 0;

  function addCondition() {
    setConditions((cs) => [...cs, { kind: "threat_group_in", values: [] }]);
  }

  function updateCondition(idx: number, next: IRCondition) {
    setConditions((cs) => cs.map((c, i) => (i === idx ? next : c)));
  }

  function removeCondition(idx: number) {
    setConditions((cs) => cs.filter((_, i) => i !== idx));
  }

  return (
    <div className="rounded-md border border-foreground/10 bg-foreground/[0.02] p-4 space-y-4">
      <div className="flex items-center gap-2">
        <span className="text-[11px] uppercase tracking-widest text-foreground/55">
          Combinator
        </span>
        <div className="inline-flex rounded-full border border-foreground/10">
          {(["AND", "OR"] as const).map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCombinator(c)}
              className={
                "px-3 py-1 text-[12px] font-mono first:rounded-l-full last:rounded-r-full " +
                (combinator === c
                  ? "bg-primary/15 text-foreground"
                  : "text-foreground/65 hover:text-foreground")
              }
            >
              {c}
            </button>
          ))}
        </div>
        <span className="text-[12px] text-foreground/55">
          {combinator === "AND" ? "all conditions must match" : "any condition matches"}
        </span>
      </div>

      {conditions.length === 0 ? (
        <div className="rounded-md border border-dashed border-foreground/10 p-3 text-[13px] text-foreground/65">
          No conditions yet. Add at least one to make this requirement match indicators.
        </div>
      ) : (
        <ul className="space-y-2">
          {conditions.map((c, idx) => (
            <li
              key={idx}
              className="flex items-start gap-2 rounded-md border border-foreground/10 bg-card p-2"
            >
              <ConditionEditor
                condition={c}
                threatGroups={threatGroups}
                onChange={(next) => updateCondition(idx, next)}
              />
              <button
                type="button"
                onClick={() => removeCondition(idx)}
                aria-label="Remove condition"
                className="rounded-md p-1.5 text-foreground/65 hover:bg-foreground/[0.06] hover:text-foreground"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <button
        type="button"
        onClick={addCondition}
        className="inline-flex items-center gap-1.5 rounded-md border border-foreground/10 bg-transparent px-3 py-1.5 text-[13px] text-foreground/85 hover:border-foreground/25 hover:text-foreground"
      >
        <Plus className="h-3 w-3" />
        Add condition
      </button>

      <div className="flex items-center justify-end gap-2 border-t border-foreground/10 pt-3">
        <Button variant="outline" size="sm" onClick={onCancel}>
          Cancel
        </Button>
        <Button
          size="sm"
          disabled={!canSave}
          onClick={() => onSave({ combinator, conditions })}
          className="bg-primary text-primary-foreground hover:bg-primary/90"
        >
          Save rule
        </Button>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────

function ConditionEditor({
  condition,
  threatGroups,
  onChange,
}: {
  condition: IRCondition;
  threatGroups: ThreatGroup[];
  onChange: (next: IRCondition) => void;
}) {
  return (
    <div className="flex-1 space-y-2 min-w-0">
      <Select
        value={condition.kind}
        onValueChange={(kind) => onChange(emptyConditionOfKind(kind as IRCondition["kind"]))}
      >
        <SelectTrigger className="h-8 text-[13px]">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {CONDITION_KINDS.map((k) => (
            <SelectItem key={k.kind} value={k.kind} className="text-[13px]">
              {k.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <ValuesEditor condition={condition} threatGroups={threatGroups} onChange={onChange} />
    </div>
  );
}

function emptyConditionOfKind(kind: IRCondition["kind"]): IRCondition {
  switch (kind) {
    case "threat_group_in":
      return { kind: "threat_group_in", values: [] };
    case "activity_class_in":
      return { kind: "activity_class_in", values: [] };
    case "technique_in":
      return { kind: "technique_in", values: [] };
    case "tag_in":
      return { kind: "tag_in", values: [] };
    case "indicator_type_in":
      return { kind: "indicator_type_in", values: [] };
    case "cve_linked":
      return { kind: "cve_linked" };
    case "kev_linked":
      return { kind: "kev_linked" };
  }
}

function ValuesEditor({
  condition,
  threatGroups,
  onChange,
}: {
  condition: IRCondition;
  threatGroups: ThreatGroup[];
  onChange: (next: IRCondition) => void;
}) {
  switch (condition.kind) {
    case "threat_group_in":
      return (
        <MultiSelect
          options={threatGroups.map((g) => ({ value: g.id, label: g.canonicalName }))}
          values={condition.values}
          onChange={(values) => onChange({ kind: "threat_group_in", values })}
          placeholder="Select threat actor…"
        />
      );
    case "activity_class_in":
      return (
        <MultiSelect
          options={ACTIVITY_CLASSES.map((a) => ({ value: a, label: a.replace(/_/g, " ") }))}
          values={condition.values}
          onChange={(values) =>
            onChange({ kind: "activity_class_in", values: values as ActivityClass[] })
          }
          placeholder="Select activity class…"
        />
      );
    case "indicator_type_in":
      return (
        <MultiSelect
          options={INDICATOR_TYPES.map((t) => ({ value: t, label: t.toUpperCase() }))}
          values={condition.values}
          onChange={(values) =>
            onChange({ kind: "indicator_type_in", values: values as IndicatorType[] })
          }
          placeholder="Select indicator type…"
        />
      );
    case "technique_in":
      return (
        <TextValues
          values={condition.values}
          placeholder="Technique ID (e.g. T1566.001)"
          renderLabel={(id) => {
            const t = lookupTechnique(id);
            return `${t.id} · ${t.name}`;
          }}
          onChange={(values) => onChange({ kind: "technique_in", values })}
        />
      );
    case "tag_in":
      return (
        <TextValues
          values={condition.values}
          placeholder="Tag (e.g. beacon)"
          onChange={(values) => onChange({ kind: "tag_in", values })}
        />
      );
    case "cve_linked":
      return (
        <p className="text-[13px] text-foreground/65">
          Matches indicators with any explicit CVE link in your tenant.
        </p>
      );
    case "kev_linked":
      return (
        <p className="text-[13px] text-foreground/65">
          Matches indicators linked to a CVE on the CISA KEV catalog.
        </p>
      );
  }
}

// ─────────────────────────────────────────────────────────────────────────────

function MultiSelect({
  options,
  values,
  onChange,
  placeholder,
}: {
  options: Array<{ value: string; label: string }>;
  values: string[];
  onChange: (values: string[]) => void;
  placeholder: string;
}) {
  const remaining = useMemo(
    () => options.filter((o) => !values.includes(o.value)),
    [options, values]
  );

  return (
    <div className="space-y-1.5">
      {values.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {values.map((v) => {
            const label = options.find((o) => o.value === v)?.label ?? v;
            return (
              <button
                key={v}
                type="button"
                onClick={() => onChange(values.filter((x) => x !== v))}
                className="inline-flex items-center gap-1 rounded-full border border-foreground/10 bg-foreground/[0.04] dark:bg-black/20 px-2 py-0.5 text-[12px] text-foreground/85 hover:border-foreground/25"
              >
                {label}
                <span className="text-foreground/55">×</span>
              </button>
            );
          })}
        </div>
      )}
      {remaining.length > 0 && (
        <Select
          value=""
          onValueChange={(v) => {
            if (v && !values.includes(v)) onChange([...values, v]);
          }}
        >
          <SelectTrigger className="h-7 text-[12px]">
            <SelectValue placeholder={placeholder} />
          </SelectTrigger>
          <SelectContent>
            {remaining.map((o) => (
              <SelectItem key={o.value} value={o.value} className="text-[12px]">
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
    </div>
  );
}

function TextValues({
  values,
  placeholder,
  renderLabel,
  onChange,
}: {
  values: string[];
  placeholder: string;
  renderLabel?: (v: string) => string;
  onChange: (values: string[]) => void;
}) {
  const [draft, setDraft] = useState("");

  function add() {
    const v = draft.trim();
    if (!v || values.includes(v)) return;
    onChange([...values, v]);
    setDraft("");
  }

  return (
    <div className="space-y-1.5">
      {values.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {values.map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => onChange(values.filter((x) => x !== v))}
              className="inline-flex items-center gap-1 rounded-full border border-foreground/10 bg-foreground/[0.04] dark:bg-black/20 px-2 py-0.5 text-[12px] text-foreground/85 hover:border-foreground/25"
            >
              {renderLabel ? renderLabel(v) : v}
              <span className="text-foreground/55">×</span>
            </button>
          ))}
        </div>
      )}
      <div className="flex gap-1.5">
        <Input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
          }}
          placeholder={placeholder}
          className="h-7 text-[12px]"
        />
        <button
          type="button"
          onClick={add}
          disabled={!draft.trim()}
          className="rounded-md border border-foreground/10 px-2 text-[12px] text-foreground/85 hover:border-foreground/25 disabled:opacity-50"
        >
          Add
        </button>
      </div>
    </div>
  );
}
