import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { NewsChrome } from "@/components/news/news-chrome";
import { BRAND_NAME } from "@/lib/brand";
import {
  NEWS_CATEGORIES,
  formatNewsCategory,
  formatNewsDate,
  isNewsCategory,
  listNewsByCategory,
  listNewsPosts,
  newsArticleHref,
  newsIndexHref,
  type NewsCategory,
} from "@/lib/news/posts";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: `News · ${BRAND_NAME}`,
  description: `Features, capabilities, walkthroughs, and product direction from ${BRAND_NAME}.`,
};

function resolveCategory(raw: string | string[] | undefined): NewsCategory | null {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value || !isNewsCategory(value)) return null;
  return value;
}

function isFromDocs(raw: string | string[] | undefined): boolean {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return value === "docs";
}

export default function NewsIndexPage({
  searchParams,
}: {
  searchParams?: { category?: string | string[]; from?: string | string[] };
}) {
  const category = resolveCategory(searchParams?.category);
  const fromDocs = isFromDocs(searchParams?.from);
  const posts = category ? listNewsByCategory(category) : listNewsPosts();

  return (
    <NewsChrome fromDocs={fromDocs}>
      <main className="mx-auto w-full max-w-6xl px-6 py-12 lg:py-16">
        <header className="max-w-2xl space-y-4">
          <p className="text-[13px] uppercase tracking-[0.18em] text-foreground/70">
            {BRAND_NAME}
          </p>
          <h1 className="text-[40px] font-medium leading-[1.02] tracking-[-0.025em] text-foreground md:text-[48px]">
            News
          </h1>
          <p className="text-[16px] leading-relaxed text-foreground/70">
            Features, capabilities, walkthroughs, and direction — how the product works and how to
            use it. Shipped-change notes live on{" "}
            <Link href="/docs/releases" className="underline hover:text-foreground">
              Releases
            </Link>
            .
          </p>
        </header>

        <nav
          className={cn(
            "mt-10 inline-flex max-w-full flex-wrap items-center gap-0.5 rounded-full p-[3px]",
            "border border-foreground/15 bg-white/55 dark:bg-white/[0.08]",
            "shadow-[inset_0_1px_0_rgba(255,255,255,0.7),0_8px_28px_-18px_rgba(0,0,0,0.35)]",
            "backdrop-blur-xl"
          )}
          aria-label="Filter by category"
        >
          <CategoryChip
            href={newsIndexHref({ fromDocs })}
            label="All"
            isActive={!category}
          />
          {NEWS_CATEGORIES.map((entry) => (
            <CategoryChip
              key={entry}
              href={newsIndexHref({ category: entry, fromDocs })}
              label={formatNewsCategory(entry)}
              isActive={category === entry}
            />
          ))}
        </nav>

        <ul className="mt-8 space-y-3">
          {posts.map((post) => (
            <li key={post.slug}>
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
          <p className="mt-8 text-[14px] text-foreground/65">No posts in this category yet.</p>
        ) : null}
      </main>
    </NewsChrome>
  );
}

function CategoryChip({
  href,
  label,
  isActive,
}: {
  href: string;
  label: string;
  isActive: boolean;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "shrink-0 whitespace-nowrap rounded-full px-3.5 py-1.5 text-[13px] font-medium transition-colors",
        isActive
          ? "bg-[#0B1018] text-[#F3F4F4] shadow-[inset_0_1px_0_rgba(255,255,255,0.18)]"
          : "text-foreground/75 hover:text-foreground"
      )}
      style={isActive ? { color: "#F3F4F4" } : undefined}
      aria-current={isActive ? "page" : undefined}
    >
      {label}
    </Link>
  );
}
