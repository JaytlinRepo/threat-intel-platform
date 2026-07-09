import Link from "next/link";
import type { Metadata } from "next";
import { findLookupShareByToken } from "@/lib/ide/lookup-share-repository";
import { BRAND_NAME, BRAND_WORDMARK } from "@/lib/brand";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { absolute: `Shared indicator report · ${BRAND_NAME}` },
  robots: { index: false, follow: false },
};

function TlpBadge({ tlp }: { tlp: string }) {
  const color = /red/i.test(tlp)
    ? "border-red-500/40 text-red-200 bg-red-500/10"
    : /amber/i.test(tlp)
      ? "border-amber-500/40 text-amber-200 bg-amber-500/10"
      : /green/i.test(tlp)
        ? "border-emerald-500/40 text-emerald-200 bg-emerald-500/10"
        : "border-white/25 text-[#D6D8D8]/80 bg-white/[0.05]";
  return (
    <span className={`rounded border px-2 py-0.5 font-mono text-[11px] tracking-wide ${color}`}>
      {tlp}
    </span>
  );
}

function NotAvailable() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#0F1523] px-6 text-center text-[#D6D8D8]">
      <span className="text-[13px] uppercase tracking-[0.2em] text-[#D6D8D8]/45">
        {BRAND_WORDMARK}
      </span>
      <h1 className="text-[22px] font-medium">This shared report isn&apos;t available</h1>
      <p className="max-w-md text-[14px] text-[#D6D8D8]/65">
        The link may have been revoked, expired, or never existed. Ask whoever shared it for a
        fresh link.
      </p>
      <Link
        href="/lookup"
        className="mt-2 rounded-md bg-[#D6D8D8] px-4 py-2 text-[14px] font-medium text-[#0F1523] hover:bg-white"
      >
        Research any indicator
      </Link>
    </main>
  );
}

export default async function SharedLookupReportPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const share = await findLookupShareByToken(token);
  if (!share) return <NotAvailable />;

  const { report } = share;

  return (
    <main className="min-h-screen bg-[#0F1523] text-[#D6D8D8]">
      <header className="border-b border-white/10">
        <div className="mx-auto flex h-[64px] max-w-3xl items-center justify-between px-6">
          <span className="text-[15px] font-semibold tracking-[0.14em]">{BRAND_WORDMARK}</span>
          <Link
            href="/lookup"
            className="text-[13px] text-[#D6D8D8]/70 underline hover:text-[#D6D8D8]"
          >
            Research your own →
          </Link>
        </div>
      </header>

      <article className="mx-auto max-w-3xl px-6 py-8">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <span className="text-[12px] uppercase tracking-[0.16em] text-[#D6D8D8]/50">
            Shared indicator report
          </span>
          <TlpBadge tlp={report.reportSensitivity} />
        </div>

        <h1 className="text-[24px] font-medium leading-snug">{report.title}</h1>
        <p className="mt-1 text-[12px] text-[#D6D8D8]/45">
          Snapshot generated {new Date(report.generatedAt).toLocaleString()} · read-only
        </p>

        <p className="mt-5 rounded-lg border border-white/10 bg-white/[0.03] p-4 text-[15px] leading-relaxed">
          {report.headline}
        </p>

        <section className="mt-6">
          <h2 className="text-[12px] uppercase tracking-[0.14em] text-[#D6D8D8]/55">Profile</h2>
          <dl className="mt-2 divide-y divide-white/[0.06] rounded-lg border border-white/[0.06]">
            {report.profileRows.map((row) => (
              <div key={row.label} className="flex gap-4 px-3 py-2 text-[13px]">
                <dt className="w-40 shrink-0 text-[#D6D8D8]/55">{row.label}</dt>
                <dd className="min-w-0 flex-1 break-words font-mono text-[#D6D8D8]/90">
                  {row.value}
                </dd>
              </div>
            ))}
          </dl>
        </section>

        {report.maliciousnessParagraph && (
          <section className="mt-6">
            <h2 className="text-[12px] uppercase tracking-[0.14em] text-[#D6D8D8]/55">Assessment</h2>
            <p className="mt-2 text-[14px] leading-relaxed text-[#D6D8D8]/85">
              {report.maliciousnessParagraph}
            </p>
          </section>
        )}

        {(report.briefSummary || (report.briefBullets && report.briefBullets.length > 0)) && (
          <section className="mt-6">
            <h2 className="text-[12px] uppercase tracking-[0.14em] text-[#D6D8D8]/55">
              Analyst summary
            </h2>
            {report.briefSummary && (
              <p className="mt-2 text-[14px] leading-relaxed text-[#D6D8D8]/85">
                {report.briefSummary}
              </p>
            )}
            {report.briefBullets && report.briefBullets.length > 0 && (
              <ul className="mt-2 space-y-1.5">
                {report.briefBullets.map((b, i) => (
                  <li key={i} className="flex gap-2 text-[13px] text-[#D6D8D8]/80">
                    <span className="text-[#D6D8D8]/40">·</span>
                    <span>{b}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {report.assessmentBullets.length > 0 && (
          <section className="mt-6">
            <h2 className="text-[12px] uppercase tracking-[0.14em] text-[#D6D8D8]/55">
              Key findings
            </h2>
            <ul className="mt-2 space-y-1.5">
              {report.assessmentBullets.map((b, i) => (
                <li key={i} className="flex gap-2 text-[13px] text-[#D6D8D8]/80">
                  <span className="text-[#D6D8D8]/40">·</span>
                  <span>{b}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {report.environmentParagraph && (
          <section className="mt-6">
            <h2 className="text-[12px] uppercase tracking-[0.14em] text-[#D6D8D8]/55">Context</h2>
            <p className="mt-2 text-[14px] leading-relaxed text-[#D6D8D8]/80">
              {report.environmentParagraph}
            </p>
          </section>
        )}

        <footer className="mt-8 border-t border-white/10 pt-4 text-[12px] text-[#D6D8D8]/45">
          Read-only snapshot shared via {BRAND_NAME}. This is not a live lookup — verify against
          primary sources before acting.{" "}
          <Link href="/lookup" className="underline hover:text-[#D6D8D8]/70">
            Run your own lookups →
          </Link>
        </footer>
      </article>
    </main>
  );
}
