"use client";

import { MitreTechniqueExplain } from "@/components/mitre/mitre-technique-explain";
import { groupTechniquesByTactic, TACTIC_LABEL } from "@/lib/mitre";

export function IndicatorMitreTechniques({
  techniqueIds,
  embedded = false,
}: {
  techniqueIds: string[];
  embedded?: boolean;
}) {
  if (techniqueIds.length === 0) return null;
  const grouped = groupTechniquesByTactic(techniqueIds);
  return (
    <section>
      {!embedded && (
        <div className="mb-2 flex items-baseline justify-between gap-2 text-[12px] uppercase tracking-[0.18em] text-foreground/70">
          <span>ATT&amp;CK techniques · {techniqueIds.length}</span>
          <span className="text-[10px] font-mono normal-case tracking-normal text-foreground/55">
            MITRE ATT&amp;CK Enterprise
          </span>
        </div>
      )}
      <div className={embedded ? "space-y-2" : "space-y-2 rounded-md border border-foreground/10 bg-foreground/[0.02] p-3"}>
        {grouped.map(({ tactic, techniques }) => (
          <div key={tactic} className="space-y-1">
            <div className="text-[11px] uppercase tracking-widest text-foreground/55">
              {TACTIC_LABEL[tactic]}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {techniques.map((t) => (
                <MitreTechniqueExplain
                  key={t.id}
                  techniqueId={t.id}
                  name={t.name}
                  variant="chip"
                />
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
