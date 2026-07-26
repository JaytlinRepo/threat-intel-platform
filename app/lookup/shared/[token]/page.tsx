import Link from "next/link";
import type { Metadata } from "next";
import {
  findLookupShareByToken,
  findLookupShareByTokenForMeta,
} from "@/lib/ide/lookup-share-repository";
import { BRAND_NAME } from "@/lib/brand";
import { PageBrandHeader } from "@/components/shell/brand-mark";

export const dynamic = "force-dynamic";

function TlpBadge({ tlp }: { tlp: string }) {
  const color = /red/i.test(tlp)
    ? "border-red-500/40 text-red-200 bg-red-500/10"
    : /amber/i.test(tlp)
      ? "border-amber-500/40 text-amber-200 bg-amber-500/10"
      : /green/i.test(tlp)
        ? "border-emerald-500/40 text-emerald-200 bg-emerald-500/10"
        : "border-foreground/25 text-foreground/80 bg-foreground/[0.05]";
  return (
    <span className={`rounded border px-2 py-0.5 font-mono text-[11px] tracking-wide ${color}`}>
      {tlp}
    </span>
  );
}

function NotAvailable() {
  return (
    <div className="flex min-h-screen flex-col bg-transparent text-foreground">
      <PageBrandHeader />
      <main className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
        <h1 className="text-[22px] font-medium">This shared report isn&apos;t available</h1>
        <p className="max-w-md text-[14px] text-foreground/65">
          The link may have been revoked or never existed. Ask whoever shared it for a fresh link.
        </p>
        <Link
          href="/lookup"
          className="mt-2 rounded-md bg-primary px-4 py-2 text-[14px] font-medium text-primary-foreground hover:bg-primary/90"
        >
          Research any indicator
        </Link>
      </main>
    </div>
  );
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ token: string }>;
}): Promise<Metadata> {
  const { token } = await params;
  const share = await findLookupShareByTokenForMeta(token);
  if (!share) {
    return {
      title: { absolute: `Shared indicator report · ${BRAND_NAME}` },
      robots: { index: false, follow: false },
    };
  }

  const score = share.report.verdict?.score;
  const severity = share.report.verdict?.severityLabel;
  const titleScore =
    score != null ? `${severity ?? "Score"} ${score}` : share.report.headline.slice(0, 80);
  const title = `${share.indicatorValue} · ${titleScore} · ${BRAND_NAME}`;
  const description =
    share.report.headline ||
    `Shared Lookup verdict for ${share.indicatorValue} (${share.indicatorType}).`;

  return {
    title: { absolute: title },
    description,
    robots: { index: false, follow: false },
    openGraph: {
      title,
      description,
      type: "website",
      siteName: BRAND_NAME,
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
    },
  };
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
    <main className="min-h-screen bg-transparent text-foreground">
      <PageBrandHeader
        end={
          <Link
            href="/lookup"
            className="text-[13px] text-foreground/70 underline hover:text-foreground"
          >
            Research your own →
          </Link>
        }
      />

      <article className="mx-auto max-w-3xl px-6 py-8">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <span className="text-[12px] uppercase tracking-[0.16em] text-foreground/50">
            Shared indicator report
          </span>
          <TlpBadge tlp={report.reportSensitivity} />
        </div>

        <h1 className="text-[24px] font-medium leading-snug">{report.title}</h1>
        <p className="mt-1 text-[12px] text-foreground/45">
          Snapshot generated {new Date(report.generatedAt).toLocaleString()} · read-only
        </p>

        <p className="mt-5 rounded-lg border border-foreground/10 bg-foreground/[0.03] p-4 text-[15px] leading-relaxed">
          {report.headline}
        </p>

        <section className="mt-6">
          <h2 className="text-[12px] uppercase tracking-[0.14em] text-foreground/55">Profile</h2>
          <dl className="mt-2 divide-y divide-foreground/[0.06] rounded-lg border border-white/[0.06]">
            {report.profileRows.map((row) => (
              <div key={row.label} className="flex gap-4 px-3 py-2 text-[13px]">
                <dt className="w-40 shrink-0 text-foreground/55">{row.label}</dt>
                <dd className="min-w-0 flex-1 break-words font-mono text-foreground/90">
                  {row.value}
                </dd>
              </div>
            ))}
          </dl>
        </section>

        {report.maliciousnessParagraph && (
          <section className="mt-6">
            <h2 className="text-[12px] uppercase tracking-[0.14em] text-foreground/55">Assessment</h2>
            <p className="mt-2 text-[14px] leading-relaxed text-foreground/85">
              {report.maliciousnessParagraph}
            </p>
          </section>
        )}

        {(report.briefSummary || (report.briefBullets && report.briefBullets.length > 0)) && (
          <section className="mt-6">
            <h2 className="text-[12px] uppercase tracking-[0.14em] text-foreground/55">
              Analyst summary
            </h2>
            {report.briefSummary && (
              <p className="mt-2 text-[14px] leading-relaxed text-foreground/85">
                {report.briefSummary}
              </p>
            )}
            {report.briefBullets && report.briefBullets.length > 0 && (
              <ul className="mt-2 space-y-1.5">
                {report.briefBullets.map((b, i) => (
                  <li key={i} className="flex gap-2 text-[13px] text-foreground/80">
                    <span className="text-foreground/40">·</span>
                    <span>{b}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {report.assessmentBullets.length > 0 && (
          <section className="mt-6">
            <h2 className="text-[12px] uppercase tracking-[0.14em] text-foreground/55">
              Key findings
            </h2>
            <ul className="mt-2 space-y-1.5">
              {report.assessmentBullets.map((b, i) => (
                <li key={i} className="flex gap-2 text-[13px] text-foreground/80">
                  <span className="text-foreground/40">·</span>
                  <span>{b}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {report.environmentParagraph && (
          <section className="mt-6">
            <h2 className="text-[12px] uppercase tracking-[0.14em] text-foreground/55">Context</h2>
            <p className="mt-2 text-[14px] leading-relaxed text-foreground/80">
              {report.environmentParagraph}
            </p>
          </section>
        )}

        <footer className="mt-8 border-t border-foreground/10 pt-4 text-[12px] text-foreground/45">
          Read-only snapshot shared via {BRAND_NAME}. This is not a live lookup — verify against
          primary sources before acting.{" "}
          <Link href="/lookup" className="underline hover:text-foreground/70">
            Run your own lookups →
          </Link>
        </footer>
      </article>
    </main>
  );
}
