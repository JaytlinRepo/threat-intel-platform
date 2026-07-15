"use client";

import { ParticleGlobe } from "@/components/design-system";
import { LOOKUP_WORDMARK } from "@/lib/lookup-product";

/** Calm empty state when no lookup tab is active. */
export function LookupIdleView() {
  return (
    <div className="absolute inset-0 overflow-hidden">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 flex items-center justify-center"
      >
        <span className="select-none text-[clamp(1.75rem,5vw,3.5rem)] font-medium uppercase tracking-[0.2em] text-foreground/35">
          {LOOKUP_WORDMARK}
        </span>
      </div>
      <ParticleGlobe count={900} speed={0.0018} radiusFraction={0.4} />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(110% 75% at 50% 50%, rgba(15,21,35,0) 35%, rgba(15,21,35,0.65) 100%)",
        }}
      />
    </div>
  );
}
