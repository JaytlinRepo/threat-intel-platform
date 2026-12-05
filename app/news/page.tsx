import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { NewsCategoryTabs } from "@/components/news/news-category-tabs";
import { NewsChrome } from "@/components/news/news-chrome";
import { BRAND_NAME } from "@/lib/brand";
import { publicPageShareMetadata, shareMetadataBase } from "@/lib/share/metadata";
import { sessionCanPublishBlog } from "@/lib/news/blog";
import { listNewsFeed } from "@/lib/news/feed";
import {
  NEWS_ALL_INTRO,
  formatNewsCategory,
  formatNewsDate,
  isNewsTab,
  newsArticleHref,
  newsIndexHeading,
  newsIndexHref,
  newsTabIntro,
  type NewsTab,
} from "@/lib/news/posts";
import { cn } from "@/lib/utils";

const NEWS_DESCRIPTION = `Features, capabilities, walkthroughs, directions, and blog from ${BRAND_NAME}.`;

export const dynamic = "force-dynamic";

function resolveTab(raw: string | string[] | undefined): NewsTab | null {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value || !isNewsTab(value)) return null;
  return value;
}

export async function generateMetadata({
  searchParams,
}: {
  searchParams?: { category?: string | string[] };
}): Promise<Metadata> {
  const category = resolveTab(searchParams?.category);
  const heading = newsIndexHeading(category);
  const description =
    category === null ? NEWS_DESCRIPTION : newsTabIntro(category);
  const path = newsIndexHref({ category });
  return {
    metadataBase: shareMetadataBase(),
    title: `${heading} · ${BRAND_NAME}`,
    description,
    ...publicPageShareMetadata(path, {
      title: `${heading} · ${BRAND_NAME}`,
      description,
    }),
  };
}

function isFromDocs(raw: string | string[] | undefined): boolean {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return value === "docs";
}

export default async function NewsIndexPage({
  searchParams,
}: {
  searchParams?: { category?: string | string[]; from?: string | string[] };
}) {
  const category = resolveTab(searchParams?.category);
  const fromDocs = isFromDocs(searchParams?.from);
  const posts = await listNewsFeed(category);
  const canWrite = await sessionCanPublishBlog();
  const emptyCopy =
    category === "blog" ? "No posts yet." : "No posts in this category yet.";
  const heading = newsIndexHeading(category);

  return (
    <NewsChrome fromDocs={fromDocs}>
      <main className="mx-auto w-full max-w-6xl px-6 py-12 lg:py-16">
        <header className="max-w-2xl space-y-4">
          <p className="text-[13px] uppercase tracking-[0.18em] text-foreground/70">
            {BRAND_NAME}
          </p>
          <h1 className="text-[40px] font-medium leading-[1.02] tracking-[-0.025em] text-foreground md:text-[48px]">
            {heading}
          </h1>
          <p className="text-[16px] leading-relaxed text-foreground/70">
            {category === null ? (
              <>
                {NEWS_ALL_INTRO} Shipped-change notes live on{" "}
                <Link href="/docs/releases" className="underline hover:text-foreground">
                  Releases
                </Link>
                .
              </>
            ) : (
              newsTabIntro(category)
            )}
          </p>
        </header>

        <div className="mt-10">
          <NewsCategoryTabs
            category={category}
            fromDocs={fromDocs}
            canWrite={canWrite}
          />
        </div>

        <ul className="mt-8 space-y-3">
          {posts.map((post) => (
            <li key={`${post.category}-${post.slug}`}>
              <Link
                href={newsArticleHref(post.slug, { category, fromDocs })}
                className={cn(
                  "group grid grid-cols-1 gap-3 rounded-2xl border border-foreground/[0.08] p-5 transition-colors sm:grid-cols-[8.5rem_8.5rem_1fr_auto] sm:items-baseline sm:gap-4",
                  "bg-gradient-to-b from-foreground/[0.03] to-transparent",
                  "shadow-[0_10px_28px_-22px_hsl(var(--brand-magenta)/0.18)]",
                  "hover:border-foreground/15 hover:from-foreground/[0.05]"
                )}
              >
                <time
                  dateTime={post.date}
                  className="font-mono text-[12px] tabular-nums text-foreground/55"
                >
                  {formatNewsDate(post.date)}
                </time>
                <span className="text-[12px] uppercase tracking-[0.14em] text-foreground/55">
                  {formatNewsCategory(post.category)}
                </span>
                <span className="min-w-0">
                  <span className="block text-[17px] font-medium tracking-tight text-foreground">
                    {post.title}
                  </span>
                  <span className="mt-1.5 block text-[14px] leading-relaxed text-foreground/70">
                    {post.dek}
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

        {posts.length === 0 ? (
          <p className="mt-8 text-[14px] text-foreground/65">{emptyCopy}</p>
        ) : null}
      </main>
    </NewsChrome>
  );
}
