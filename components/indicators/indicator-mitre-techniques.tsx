import { groupTechniquesByTactic, mitreUrl, TACTIC_LABEL } from "@/lib/mitre";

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
        <div className="mb-2 flex items-baseline justify-between gap-2 text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
          <span>ATT&amp;CK techniques · {techniqueIds.length}</span>
          <span className="text-[10px] font-mono normal-case tracking-normal text-[#D6D8D8]/55">
            MITRE ATT&amp;CK Enterprise
          </span>
        </div>
      )}
      <div className={embedded ? "space-y-2" : "space-y-2 rounded-md border border-white/10 bg-white/[0.02] p-3"}>
        {grouped.map(({ tactic, techniques }) => (
          <div key={tactic} className="space-y-1">
            <div className="text-[11px] uppercase tracking-widest text-[#D6D8D8]/55">
              {TACTIC_LABEL[tactic]}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {techniques.map((t) => (
                <a
                  key={t.id}
                  href={mitreUrl(t.id)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-card px-2 py-1 text-[12px] text-[#D6D8D8]/90 hover:border-white/25 hover:text-[#D6D8D8]"
                >
                  <span className="font-mono text-[#D6D8D8]/65">{t.id}</span>
                  <span>{t.name}</span>
                </a>
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
