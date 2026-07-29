import type { ReactNode } from "react";
import { BRAND_PANEL_CLASS } from "@/components/design-system";
import type { IndicatorIntelProfile } from "@/lib/indicator-intel-profile";
import { cn } from "@/lib/utils";

/**
 * Vendor-sourced assessment used when brief synthesis is unavailable.
 *
 * Lookup overview must not mount this under thinking (decisions §38) — Assessment
 * holds narration until the full brief is ready, then reveals once. If a caller
 * still passes `thinking`, render narration only so InstantAssessment facts never
 * flash under the thinking slot and swap later.
 */
export function LookupInstantAssessment({
  profile,
  thinking,
}: {
  profile: IndicatorIntelProfile;
  /** When set, Assessment is still synthesizing — show narration only. */
  thinking?: ReactNode;
}) {
  if (thinking) {
    return (
      <section className={cn(BRAND_PANEL_CLASS, "p-4 md:p-5")}>
        <h3 className="text-[12px] uppercase tracking-[0.18em] text-foreground/65">
          Assessment
        </h3>
        <div className="mt-3">{thinking}</div>
      </section>
    );
  }

  const { headline, summary, verdictLine, glanceWhy } = profile.assessment;
  const lead = glanceWhy ?? summary;
  const bullets = profile.unifiedBullets.slice(0, 5);

  return (
    <section className={cn(BRAND_PANEL_CLASS, "p-4 md:p-5")}>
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
    </section>
  );
}
