import type { ReactNode } from "react";
import type { IndicatorIntelProfile } from "@/lib/indicator-intel-profile";

/** Vendor-sourced assessment shown immediately — before optional brief synthesis. */
export function LookupInstantAssessment({
  profile,
  thinking,
}: {
  profile: IndicatorIntelProfile;
  /** Brief-synthesis narration — belongs inside Assessment, not a sibling card. */
  thinking?: ReactNode;
}) {
  const { headline, summary, verdictLine, glanceWhy } = profile.assessment;
  const lead = glanceWhy ?? summary;
  const bullets = profile.unifiedBullets.slice(0, 5);

  return (
    <section className="rounded-2xl border border-foreground/[0.08] bg-gradient-to-b from-foreground/[0.03] to-transparent p-4 shadow-[0_10px_30px_-20px_hsl(var(--brand-magenta)/0.3)] md:p-5">
      <h3 className="text-[12px] uppercase tracking-[0.18em] text-foreground/65">
        Assessment
      </h3>
      <p className="mt-3 text-[15px] font-medium leading-snug text-foreground">{headline}</p>
      <p className="mt-2 text-[14px] leading-relaxed text-foreground/80">{lead}</p>
      {bullets.length > 0 && (
        <ul className="mt-3 space-y-1.5 text-[14px] leading-relaxed text-foreground/80">
          {bullets.map((line) => (
            <li key={line} className="flex gap-2">
              <span className="shrink-0 text-foreground/40">·</span>
              <span>{line}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-[13px] text-foreground/60">{verdictLine}</p>
      {thinking ? (
        <div className="mt-4 border-t border-foreground/10 pt-3">{thinking}</div>
      ) : null}
    </section>
  );
}
