import Link from "next/link";
import { BRAND_NAME, brandDemoEmail } from "@/lib/brand";
import { LOOKUP_HOME_PATH, LOOKUP_WORDMARK, buildLookupLoginUrl } from "@/lib/lookup-product";

export function IdeLanding() {
  return (
    <div className="flex h-full min-h-screen flex-col bg-card text-[#D6D8D8]">
      <header className="border-b border-white/10">
        <div className="mx-auto flex h-[72px] max-w-7xl items-center px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="relative inline-flex h-7 w-7 items-center justify-center">
              <span className="absolute inset-0 rounded-full border-[3px] border-[#D6D8D8]" />
              <span className="absolute left-1/2 top-1/2 h-[3px] w-2.5 -translate-x-1/2 -translate-y-1/2 bg-card" />
            </span>
            <span className="text-base font-semibold tracking-[0.14em] text-[#D6D8D8]">
              {LOOKUP_WORDMARK}
            </span>
          </Link>
          <Link
            href={buildLookupLoginUrl(LOOKUP_HOME_PATH, { reauth: true })}
            className="ml-auto text-[15px] font-medium text-[#D6D8D8]/75 hover:text-[#D6D8D8]"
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
          Free, Pro, and Max plans with monthly usage limits.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link
            href="/signup"
            className="rounded-lg bg-[#D6D8D8] px-5 py-2.5 text-[15px] font-medium text-[#0F1523]"
          >
            Create account
          </Link>
          <Link
            href={buildLookupLoginUrl(LOOKUP_HOME_PATH, { reauth: true })}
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
