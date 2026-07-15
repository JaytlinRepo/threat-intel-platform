import Link from "next/link";
import type { Metadata } from "next";
import { findIndicatorReportShareByToken } from "@/lib/indicator-report-share-repository";
import { BRAND_NAME } from "@/lib/brand";
import { PageBrandHeader } from "@/components/shell/brand-mark";
import { IndicatorReportPreview } from "@/components/indicators/indicator-report-preview";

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
          The link may have been revoked, expired, or never existed. Ask whoever shared it for a
          fresh link.
        </p>
        <Link
          href="/login"
          className="mt-2 rounded-md bg-primary px-4 py-2 text-[14px] font-medium text-primary-foreground hover:bg-primary/90"
        >
          Sign in
        </Link>
      </main>
    </div>
  );
}

export default async function SharedIndicatorReportPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const share = await findIndicatorReportShareByToken(token);
  if (!share) return <NotAvailable />;

  return (
    <main className="min-h-screen bg-transparent text-foreground">
      <PageBrandHeader
        end={
          <div className="flex items-center gap-3">
            <TlpBadge tlp={share.tlp} />
            <Link
              href="/login"
              className="text-[13px] text-foreground/70 underline hover:text-foreground"
            >
              Sign in →
            </Link>
          </div>
        }
      />
      <div className="mx-auto max-w-5xl px-4 py-6 md:px-8">
        <p className="mb-4 text-[12px] uppercase tracking-[0.16em] text-foreground/50">
          Shared indicator report · read-only
        </p>
        <div className="overflow-hidden rounded-xl border border-foreground/10 bg-card shadow-2xl">
          <IndicatorReportPreview report={share.report} />
        </div>
      </div>
    </main>
  );
}
