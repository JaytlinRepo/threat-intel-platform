"use client";

import { ParticleGlobe } from "@/components/design-system";
import { LOOKUP_WORDMARK } from "@/lib/lookup-product";

/** Globe + 3D wordmark shown when no lookup tab is active. */
export function LookupIdleView() {
  return (
    <div className="absolute inset-0 overflow-hidden">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 flex items-center justify-center"
        style={{ perspective: "800px" }}
      >
        <span
          className="select-none font-semibold uppercase text-[#D6D8D8]/45"
          style={{
            fontSize: "clamp(2rem, 6vw, 4.5rem)",
            letterSpacing: "0.12em",
            transform: "rotateX(24deg) rotateZ(-1deg)",
            transformStyle: "preserve-3d",
            textShadow: [
              "0 1px 0 rgba(120,126,130,0.5)",
              "0 2px 0 rgba(110,116,120,0.45)",
              "0 3px 0 rgba(100,106,110,0.4)",
              "0 4px 0 rgba(90,96,100,0.35)",
              "0 6px 10px rgba(0,0,0,0.5)",
              "0 12px 24px rgba(0,0,0,0.4)",
            ].join(", "),
          }}
        >
          {LOOKUP_WORDMARK}
        </span>
      </div>
      <ParticleGlobe count={2600} speed={0.0022} radiusFraction={0.42} />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(120% 80% at 50% 50%, rgba(15,21,35,0) 30%, rgba(15,21,35,0.55) 75%, rgba(15,21,35,0.9) 100%)",
        }}
      />
    </div>
  );
}
