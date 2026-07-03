"use client";

import { groupTechniquesByTactic, mitreUrl, lookupTechnique } from "@/lib/mitre";
import type { ActivityClass } from "@/lib/types";

export function MitrePanel({
  techniqueIds,
  activityClass,
  hasEnrichment = true,
}: {
  techniqueIds: string[];
  activityClass?: ActivityClass | null;
  hasEnrichment?: boolean;
}) {
  if (techniqueIds.length === 0) {
    if (!hasEnrichment) {
      return (
        <p className="text-[13px] text-[#D6D8D8]/55">
          No vendor enrichment yet. Run the lookup again to map ATT&CK techniques.
        </p>
      );
    }
    return (
      <div className="space-y-2">
        <p className="text-[13px] text-[#D6D8D8]/70">
          No adversary techniques to map — vendor sources report no malicious
          activity for this indicator.
        </p>
        <p className="text-[12px] text-[#D6D8D8]/55">
          ATT&CK techniques are only shown when enrichment surfaces malicious
          behavior. A clean result here is expected for benign infrastructure.
        </p>
      </div>
    );
  }

  const grouped = groupTechniquesByTactic(techniqueIds);
  const activityLabel = activityClass?.replace(/_/g, " ");

  return (
    <div className="space-y-3">
      <p className="text-[13px] text-[#D6D8D8]/65">
        Suggested ATT&CK techniques from enrichment context — reference mapping, not attribution.
      </p>
      {activityLabel && activityClass !== "unknown" && (
        <p className="text-[13px] text-[#D6D8D8]/70">
          Inferred activity:{" "}
          <span className="font-medium text-[#D6D8D8]/85">{activityLabel}</span>
        </p>
      )}
      {grouped.map(({ tactic, techniques }) => (
        <div key={tactic}>
          <div className="mb-1.5 text-[11px] uppercase tracking-[0.14em] text-[#D6D8D8]/50">
            {tactic.replace(/-/g, " ")}
          </div>
          <ul className="space-y-1">
            {techniques.map((technique) => (
              <li key={technique.id} className="text-[13px]">
                <a
                  href={mitreUrl(technique.id)}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[#D6D8D8]/85 underline decoration-white/20 hover:decoration-white/50"
                >
                  {technique.id}
                </a>{" "}
                <span className="text-[#D6D8D8]/70">{lookupTechnique(technique.id).name}</span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
