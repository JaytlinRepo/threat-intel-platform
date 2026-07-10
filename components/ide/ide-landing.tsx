import Link from "next/link";
import { BRAND_NAME, brandDemoEmail } from "@/lib/brand";
import { LOOKUP_WORDMARK, buildLookupLoginUrl } from "@/lib/lookup-product";
import { BrandMarkLink } from "@/components/shell/brand-mark";

export function IdeLanding() {
  return (
    <div className="flex h-full min-h-screen flex-col bg-transparent text-[#D6D8D8]">
      <header className="border-b border-white/10">
        <div className="flex h-[72px] w-full items-center justify-between gap-6 px-6 md:px-10">
          <BrandMarkLink href="/" />
          <Link
            href={buildLookupLoginUrl()}
            className="text-[15px] font-medium text-[#D6D8D8]/75 hover:text-[#D6D8D8]"
          >
            Sign in
          </Link>
        </div>
      </header>

      <main className="flex flex-1 flex-col items-center justify-center px-6 py-16 text-center">
        <p className="text-[13px] uppercase tracking-[0.2em] text-[#D6D8D8]/55">{LOOKUP_WORDMARK}</p>
        <h1 className="mt-4 max-w-2xl text-[32px] font-medium tracking-[-0.02em] md:text-[40px]">
          Research any indicator. See what every vendor reports.
        </h1>
        <p className="mt-4 max-w-xl text-[16px] text-[#D6D8D8]/70">
          Full multi-vendor enrichment, sourced briefs, report export, and an agent assistant.
          Daily lookup limits; Pro and Max pace monthly agent-token quotas.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link
            href="/signup"
            className="rounded-lg bg-[#D6D8D8] px-5 py-2.5 text-[15px] font-medium text-[#0B1018]"
          >
            Create account
          </Link>
          <Link
            href={buildLookupLoginUrl()}
            className="rounded-lg border border-white/15 px-5 py-2.5 text-[15px] text-[#D6D8D8]/85"
          >
            Sign in
          </Link>
        </div>
        <p className="mt-10 max-w-lg text-[13px] text-[#D6D8D8]/55">
          Need {BRAND_NAME} for your organization — team dashboards, cases, and integrations?{" "}
          <a href={`mailto:${brandDemoEmail()}`} className="underline hover:text-[#D6D8D8]/70">
            Contact sales
          </a>
          .
        </p>
      </main>
    </div>
  );
}
