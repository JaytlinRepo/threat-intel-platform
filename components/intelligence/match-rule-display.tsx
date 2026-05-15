"use client";

// Render an IRMatchRule as plain English. The CTI lead lands on an IR detail
// page and sees the actual logic ("match indicators where threat group is one
// of APT29, Volt Typhoon") instead of having to read code. IDs resolve to
// canonical names — technique IDs via lib/mitre, threat-group IDs via the
// store, activity classes via the humanActivity helper.

import Link from "next/link";
import type { IRCondition, IRMatchRule, ThreatGroup } from "@/lib/types";
import { lookupTechnique, mitreUrl } from "@/lib/mitre";

export interface MatchRuleDisplayProps {
  rule: IRMatchRule;
  threatGroups: ThreatGroup[];
}

export function MatchRuleDisplay({ rule, threatGroups }: MatchRuleDisplayProps) {
  const groupNameById = new Map(threatGroups.map((g) => [g.id, g.canonicalName]));

  if (rule.conditions.length === 0) {
    return (
      <div className="rounded-md border border-white/10 bg-white/[0.02] p-3 text-[13px] text-[#D6D8D8]/65">
        No conditions — this rule matches nothing. An admin needs to add at least one condition.
      </div>
    );
  }

  return (
    <div className="rounded-md border border-white/10 bg-white/[0.02] p-3 text-[13px]">
      <div className="mb-2 flex items-center gap-2 text-[11px] uppercase tracking-widest text-[#D6D8D8]/55">
        <span>Combinator</span>
        <span className="rounded border border-white/10 bg-card px-1.5 py-0.5 font-mono normal-case tracking-normal text-[#D6D8D8]/85">
          {rule.combinator}
        </span>
        <span className="text-[#D6D8D8]/45">
          {rule.combinator === "AND"
            ? "— every condition must match"
            : "— any condition matches"}
        </span>
      </div>
      <ul className="space-y-1.5">
        {rule.conditions.map((c, idx) => (
          <li key={idx} className="flex items-baseline gap-2">
            <span className="select-none text-[#D6D8D8]/45">{idx === 0 ? "•" : rule.combinator === "AND" ? "and" : "or"}</span>
            <ConditionRow condition={c} groupNameById={groupNameById} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function ConditionRow({
  condition,
  groupNameById,
}: {
  condition: IRCondition;
  groupNameById: Map<string, string>;
}) {
  switch (condition.kind) {
    case "threat_group_in":
      return (
        <span className="text-[#D6D8D8]/85">
          Threat group is one of:{" "}
          <Inline values={condition.values.map((g) => groupNameById.get(g) ?? g)} />
        </span>
      );
    case "activity_class_in":
      return (
        <span className="text-[#D6D8D8]/85">
          Activity class is one of:{" "}
          <Inline values={condition.values.map((v) => v.replace(/_/g, " "))} />
        </span>
      );
    case "technique_in":
      return (
        <span className="text-[#D6D8D8]/85">
          ATT&amp;CK technique is one of:{" "}
          <span className="inline-flex flex-wrap gap-1.5">
            {condition.values.map((id) => {
              const t = lookupTechnique(id);
              return (
                <a
                  key={id}
                  href={mitreUrl(id)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded border border-white/10 bg-card px-1.5 py-0.5 text-[12px] hover:border-white/25"
                >
                  <span className="font-mono text-[#D6D8D8]/65">{t.id}</span>
                  <span className="text-[#D6D8D8]/85">{t.name}</span>
                </a>
              );
            })}
          </span>
        </span>
      );
    case "tag_in":
      return (
        <span className="text-[#D6D8D8]/85">
          Tag is one of: <Inline values={condition.values} />
        </span>
      );
    case "indicator_type_in":
      return (
        <span className="text-[#D6D8D8]/85">
          Indicator type is one of:{" "}
          <Inline values={condition.values.map((v) => v.toUpperCase())} />
        </span>
      );
    case "internal_observed":
      return (
        <span className="text-[#D6D8D8]/85">
          Internally observed is{" "}
          <Pill>{condition.value ? "true" : "false"}</Pill>
        </span>
      );
  }
}

function Inline({ values }: { values: string[] }) {
  return (
    <span className="inline-flex flex-wrap gap-1.5">
      {values.map((v) => (
        <Pill key={v}>{v}</Pill>
      ))}
    </span>
  );
}

function Pill({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center rounded border border-white/10 bg-card px-1.5 py-0.5 text-[12px] text-[#D6D8D8]/85">
      {children}
    </span>
  );
}

// Re-export to silence the unused-Link import linter if a future condition
// kind wants direct nav (e.g. "in cluster" linking to /intelligence/clusters).
void Link;
