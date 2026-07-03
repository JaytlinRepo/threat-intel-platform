"use client";

import { groupTechniquesByTactic, mitreUrl, lookupTechnique } from "@/lib/mitre";

export function MitrePanel({ techniqueIds }: { techniqueIds: string[] }) {
  if (techniqueIds.length === 0) {
    return (
      <p className="text-[13px] text-[#D6D8D8]/55">
        No MITRE techniques inferred from vendor context yet.
      </p>
    );
  }

  const grouped = groupTechniquesByTactic(techniqueIds);

  return (
    <div className="space-y-3">
      <p className="text-[13px] text-[#D6D8D8]/65">
        Suggested ATT&CK techniques from enrichment context — reference mapping, not attribution.
      </p>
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
