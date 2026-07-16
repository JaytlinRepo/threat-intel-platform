"use client";

import { countryFlagEmoji, type IndicatorTrait } from "@/lib/indicator-traits";

export function IndicatorTraitsStrip({
  traits,
  bare = false,
}: {
  traits: IndicatorTrait[];
  bare?: boolean;
}) {
  if (traits.length === 0) return null;

  return (
    <div
      className={
        bare
          ? "flex flex-wrap gap-x-5 gap-y-2.5"
          : "mt-3 flex flex-wrap gap-x-5 gap-y-2.5 border-t border-foreground/10 pt-3"
      }
    >
      {traits.map((trait) => (
        <div key={trait.id} className="min-w-0">
          <div className="text-[10px] uppercase tracking-widest text-foreground/65">
            {trait.label}
          </div>
          <div className="mt-0.5 flex items-center gap-1.5 text-[13px] text-foreground/90">
            {trait.countryCode && (
              <span className="text-base leading-none" aria-hidden>
                {countryFlagEmoji(trait.countryCode)}
              </span>
            )}
            <span className="truncate">{trait.value}</span>
          </div>
        </div>
      ))}
    </div>
  );
}
