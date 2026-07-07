import type { IndicatorIntelProfile } from "@/lib/indicator-intel-profile";

/** Vendor-sourced assessment shown immediately — before optional brief synthesis. */
export function LookupInstantAssessment({ profile }: { profile: IndicatorIntelProfile }) {
  const { headline, summary, verdictLine } = profile.assessment;
  const bullets = profile.unifiedBullets.slice(0, 5);

  return (
    <section className="rounded-lg border border-white/10 bg-white/[0.02] p-4 md:p-5">
      <h3 className="text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/65">
        Assessment
      </h3>
      <p className="mt-3 text-[15px] font-medium leading-snug text-[#D6D8D8]">{headline}</p>
      <p className="mt-2 text-[14px] leading-relaxed text-[#D6D8D8]/80">{summary}</p>
      {bullets.length > 0 && (
        <ul className="mt-3 space-y-1.5 text-[14px] leading-relaxed text-[#D6D8D8]/80">
          {bullets.map((line) => (
            <li key={line} className="flex gap-2">
              <span className="shrink-0 text-[#D6D8D8]/40">·</span>
              <span>{line}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-[13px] text-[#D6D8D8]/60">{verdictLine}</p>
    </section>
  );
}
