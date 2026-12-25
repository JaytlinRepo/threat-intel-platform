import type { Metadata } from "next";
import Link from "next/link";
import { BRAND_NAME } from "@/lib/brand";
import { publicPageShareMetadata, shareMetadataBase } from "@/lib/share/metadata";
import {
  formatReleaseDate,
  listDocsReleases,
  type DocsRelease,
} from "@/lib/docs/releases";
import { LOOKUP_PRODUCT_NAME } from "@/lib/lookup-product";
import { BRAND_CARD_WASH_BG_CLASS } from "@/components/design-system/brand-surface";

const RELEASES_DESCRIPTION = `What's new in ${BRAND_NAME} ${LOOKUP_PRODUCT_NAME} — shipped features and product changes.`;

export const metadata: Metadata = {
  metadataBase: shareMetadataBase(),
  title: `Releases · ${LOOKUP_PRODUCT_NAME} · ${BRAND_NAME}`,
  description: RELEASES_DESCRIPTION,
  ...publicPageShareMetadata("/docs/releases", {
    title: `Releases · ${LOOKUP_PRODUCT_NAME}`,
    description: RELEASES_DESCRIPTION,
  }),
};

export default function DocsReleasesPage() {
  const releases = listDocsReleases();

  return (
      <main className="mx-auto grid w-full max-w-6xl gap-10 px-6 py-12 lg:grid-cols-[240px_1fr] lg:py-16">
        <aside className="lg:sticky lg:top-32 lg:self-start">
          <div className={`rounded-2xl border border-foreground/[0.08] ${BRAND_CARD_WASH_BG_CLASS} p-4 shadow-[0_10px_28px_-22px_hsl(var(--brand-magenta)/0.18)]`}>
          <p className="text-[12px] uppercase tracking-[0.18em] text-foreground/65">
            Product
          </p>
          <h1 className="mt-2 text-[22px] font-medium tracking-tight text-foreground">
            Releases
          </h1>
          <p className="mt-2 text-[13px] leading-relaxed text-foreground/65">
            Shipped changes for {LOOKUP_PRODUCT_NAME}. Newest first.
          </p>
          <nav className="mt-6" aria-label="On this page">
            <ul className="list-none space-y-2">
              {releases.map((release) => (
                <li key={release.id}>
                  <a
                    href={`#${release.id}`}
                    className="text-[14px] leading-snug text-blue-600 transition-colors hover:text-blue-800 dark:text-blue-400 dark:hover:text-blue-200"
                  >
                    <span className="block">
                      <ReleaseNavTitle title={release.title} />
                    </span>
                    <span className="mt-0.5 block text-[11px] text-foreground/50">
                      {formatReleaseDate(release.date)}
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          </nav>
          <p className="mt-8 text-[13px] text-foreground/60">
            Opt in to email under Account → Settings → Notifications → Product updates.
          </p>
          </div>
        </aside>

        <article className="min-w-0 space-y-12">
          <header className="space-y-3 border-b border-foreground/10 pb-8">
            <p className="text-[13px] uppercase tracking-[0.18em] text-foreground/70">
              Changelog
            </p>
            <h2 className="text-3xl font-medium tracking-[-0.02em] text-foreground md:text-4xl">
              What&apos;s new
            </h2>
            <p className="max-w-2xl text-[15px] leading-relaxed text-foreground/75">
              User-facing changes to {LOOKUP_PRODUCT_NAME}. Product-update emails point here when
              you opt in.
            </p>
          </header>

          <ReleasesOnThisPage releases={releases} />

          {releases.map((release) => (
            <section
              key={release.id}
              id={release.id}
              className="scroll-mt-28 space-y-4 border-b border-white/[0.06] pb-10 last:border-b-0"
            >
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <time
                  dateTime={release.date}
                  className="font-mono text-[12px] tabular-nums text-foreground/55"
                >
                  {formatReleaseDate(release.date)}
                </time>
                <h3 className="text-[20px] font-medium tracking-tight">
                  <a
                    href={`#${release.id}`}
                    className="text-foreground hover:underline"
                  >
                    {release.title}
                  </a>
                </h3>
              </div>
              <p className="text-[15px] leading-relaxed text-foreground/75">{release.summary}</p>
              <ul className="space-y-2">
                {release.highlights.map((highlight) => (
                  <li
                    key={highlight}
                    className="flex gap-2 text-[14px] leading-relaxed text-foreground/75"
                  >
                    <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-primary/45" />
                    <span>{highlight}</span>
                  </li>
                ))}
              </ul>
              {release.links && release.links.length > 0 ? (
                <p className="flex flex-wrap gap-x-4 gap-y-1 text-[13px]">
                  {release.links.map((link) => (
                    <Link
                      key={link.href}
                      href={link.href}
                      className="text-foreground/80 underline hover:text-foreground"
                    >
                      {link.label}
                    </Link>
                  ))}
                </p>
              ) : null}
            </section>
          ))}
        </article>
      </main>
);
}

function ReleaseNavTitle({ title }: { title: string }) {
  const match = /^(\d+\.\d+)\s+—\s+(.+)$/.exec(title);
  if (!match) return title;
  return (
    <>
      <span className="whitespace-nowrap">{match[1]} —</span> {match[2]}
    </>
  );
}

function ReleasesOnThisPage({
  releases,
}: {
  releases: readonly DocsRelease[];
}) {
  if (releases.length < 2) return null;
  return (
    <nav
      aria-label="On this page"
      className="rounded-2xl border border-foreground/15 px-6 py-6"
    >
      <p className="text-[16px] font-semibold tracking-[-0.01em] text-foreground">
        On this page
      </p>
      <ul className="mt-4 list-none space-y-3">
        {releases.map((release) => (
          <li key={release.id}>
            <a
              href={`#${release.id}`}
              className="text-[15px] leading-snug text-blue-600 transition-colors hover:text-blue-800 dark:text-blue-400 dark:hover:text-blue-200"
            >
              <ReleaseNavTitle title={release.title} />
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
