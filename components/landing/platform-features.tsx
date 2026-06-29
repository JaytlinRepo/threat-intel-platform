import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { LandingPlatformSurface } from "@/lib/landing-showcase";

const PLATFORM_SIGN_IN = "/login?callbackUrl=";

export function PlatformFeatures({ surfaces }: { surfaces: LandingPlatformSurface[] }) {
  return (
    <section id="features" className="border-b border-white/10">
      <div className="mx-auto max-w-6xl px-6 py-16 md:py-20">
        <div className="max-w-2xl">
          <div className="text-[13px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
            In the product today
          </div>
          <h2 className="mt-3 text-3xl md:text-4xl font-medium tracking-[-0.02em] text-[#D6D8D8]">
            The same surfaces you get after sign-in.
          </h2>
          <p className="mt-4 text-[15px] leading-relaxed text-[#D6D8D8]/70">
            Examples below come from the seeded Acme Financial demo tenant — not a separate
            marketing mock. Open the live preview to walk the same indicators, connectors, and
            verdict math.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {surfaces.map((surface) => (
            <article
              key={surface.id}
              className="flex min-h-full flex-col rounded-xl border border-white/10 bg-white/[0.02] p-5"
            >
              <div className="text-[12px] uppercase tracking-[0.16em] text-[#D6D8D8]/70">
                {surface.eyebrow}
              </div>
              <h3 className="mt-2 text-[18px] font-medium tracking-tight text-[#D6D8D8]">
                {surface.title}
              </h3>
              <p className="mt-3 flex-1 text-[14px] leading-relaxed text-[#D6D8D8]/72">
                {surface.description}
              </p>
              <div className="mt-4 rounded-md border border-white/[0.08] bg-black/20 px-3 py-2 font-mono text-[12px] leading-relaxed text-[#D6D8D8]/78">
                {surface.example}
              </div>
              <Link
                href={`${PLATFORM_SIGN_IN}${encodeURIComponent(surface.callbackPath)}`}
                className="mt-4 inline-flex items-center gap-1.5 text-[14px] font-medium text-[#D6D8D8] hover:underline"
              >
                Open in preview <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
