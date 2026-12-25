"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { BRAND_CARD_WASH_BG_CLASS } from "@/components/design-system/brand-surface";
import { ReleasePreview } from "@/components/docs/release-preview";
import {
  docsReleasePath,
  formatReleaseDate,
  getDocsRelease,
  listDocsReleases,
} from "@/lib/docs/releases";
import { LOOKUP_PRODUCT_NAME } from "@/lib/lookup-product";
import { cn } from "@/lib/utils";

export function ReleasesBoard({ selectedId }: { selectedId?: string }) {
  const releases = listDocsReleases();
  const selected = selectedId ? getDocsRelease(selectedId) : undefined;

  return (
    <>
      <main className="mx-auto grid w-full max-w-6xl gap-10 px-6 py-12 lg:grid-cols-[240px_1fr] lg:py-16">
        <aside className="lg:sticky lg:top-32 lg:self-start">
          <div
            className={`rounded-2xl border border-foreground/[0.08] ${BRAND_CARD_WASH_BG_CLASS} p-4 shadow-[0_10px_28px_-22px_hsl(var(--brand-magenta)/0.18)]`}
          >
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
                    <Link
                      href={docsReleasePath(release)}
                      scroll={false}
                      className={cn(
                        "text-[14px] leading-snug transition-colors",
                        selectedId === release.id
                          ? "text-foreground"
                          : "text-blue-600 hover:text-blue-800 dark:text-blue-400 dark:hover:text-blue-200"
                      )}
                    >
                      <span className="block">
                        <ReleaseNavTitle title={release.title} />
                      </span>
                      <span className="mt-0.5 block text-[11px] text-foreground/50">
                        {formatReleaseDate(release.date)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
            <p className="mt-8 text-[13px] text-foreground/60">
              Opt in to email under Account → Settings → Notifications → Product updates.
            </p>
          </div>
        </aside>

        <article className="min-w-0">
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

          <ul className="mt-8 space-y-3">
            {releases.map((release) => (
              <li key={release.id} id={release.id} className="scroll-mt-28">
                <Link
                  href={docsReleasePath(release)}
                  scroll={false}
                  className={cn(
                    "group grid grid-cols-1 gap-3 rounded-2xl border border-foreground/[0.08] p-5 transition-colors sm:grid-cols-[8.5rem_1fr_auto] sm:items-baseline sm:gap-4",
                    "bg-gradient-to-b from-foreground/[0.03] to-transparent",
                    "shadow-[0_10px_28px_-22px_hsl(var(--brand-magenta)/0.18)]",
                    "hover:border-foreground/15 hover:from-foreground/[0.05]",
                    selectedId === release.id && "border-foreground/15 from-foreground/[0.05]"
                  )}
                >
                  <time
                    dateTime={release.date}
                    className="font-mono text-[12px] tabular-nums text-foreground/55"
                  >
                    {formatReleaseDate(release.date)}
                  </time>
                  <span className="min-w-0">
                    <span className="block text-[17px] font-medium tracking-tight text-foreground">
                      {release.title}
                    </span>
                    <span className="mt-1.5 block text-[14px] leading-relaxed text-foreground/70">
                      {release.summary}
                    </span>
                  </span>
                  <ArrowRight
                    className="hidden h-4 w-4 shrink-0 text-foreground/40 transition-transform group-hover:translate-x-0.5 group-hover:text-foreground/70 sm:mt-1 sm:block"
                    aria-hidden
                  />
                </Link>
              </li>
            ))}
          </ul>
        </article>
      </main>
      {selected ? <ReleasePreview release={selected} /> : null}
    </>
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
