"use client";

import { MitreTechniqueExplain } from "@/components/mitre/mitre-technique-explain";
import { groupTechniquesByTactic, lookupTechnique } from "@/lib/mitre";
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
        <p className="text-[13px] text-foreground/55">
          No vendor enrichment yet. Run the lookup again to map ATT&CK techniques.
        </p>
      );
    }
    return (
      <div className="space-y-2">
        <p className="text-[13px] text-foreground/70">
          No adversary techniques to map — vendor sources report no malicious
          activity for this indicator.
        </p>
        <p className="text-[12px] text-foreground/55">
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
      <p className="text-[13px] text-foreground/65">
        Suggested ATT&CK techniques from enrichment context — reference mapping, not attribution.
      </p>
      {activityLabel && activityClass !== "unknown" && (
        <p className="text-[13px] text-foreground/70">
          Inferred activity:{" "}
          <span className="font-medium text-foreground/85">{activityLabel}</span>
        </p>
      )}
      {grouped.map(({ tactic, techniques }) => (
        <div key={tactic}>
          <div className="mb-1.5 text-[11px] uppercase tracking-[0.14em] text-foreground/50">
            {tactic.replace(/-/g, " ")}
          </div>
          <ul className="space-y-1">
            {techniques.map((technique) => (
              <li key={technique.id} className="text-[13px]">
                <MitreTechniqueExplain
                  techniqueId={technique.id}
                  name={lookupTechnique(technique.id).name}
                  variant="link"
                />{" "}
                <span className="text-foreground/70">
                  {lookupTechnique(technique.id).name}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
