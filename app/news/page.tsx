import type { Metadata } from "next";
import Link from "next/link";
import { NewsChrome } from "@/components/news/news-chrome";
import { BRAND_NAME } from "@/lib/brand";
import {
  NEWS_CATEGORIES,
  NEWS_PATH,
  formatNewsCategory,
  formatNewsDate,
  isNewsCategory,
  listNewsByCategory,
  listNewsPosts,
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

export default function NewsIndexPage({
  searchParams,
}: {
  searchParams?: { category?: string | string[] };
}) {
  const category = resolveCategory(searchParams?.category);
  const posts = category ? listNewsByCategory(category) : listNewsPosts();

  return (
    <NewsChrome>
      <main className="mx-auto w-full max-w-6xl px-6 py-12 lg:py-16">
        <header className="max-w-2xl space-y-3">
          <p className="text-[13px] uppercase tracking-[0.18em] text-foreground/70">
            {BRAND_NAME}
          </p>
          <h1 className="text-3xl font-medium tracking-[-0.02em] text-foreground md:text-4xl">
            News
          </h1>
          <p className="text-[15px] leading-relaxed text-foreground/75">
            Features, capabilities, walkthroughs, and direction — how the product works and how to
            use it. Shipped-change notes live on{" "}
            <Link href="/docs/releases" className="underline hover:text-foreground">
              Releases
            </Link>
            .
          </p>
        </header>

        <nav
          className="mt-10 flex flex-wrap items-center gap-2 border-b border-foreground/10 pb-4"
          aria-label="Filter by category"
        >
          <CategoryChip href={NEWS_PATH} label="All" isActive={!category} />
          {NEWS_CATEGORIES.map((entry) => (
            <CategoryChip
              key={entry}
              href={`${NEWS_PATH}?category=${entry}`}
              label={formatNewsCategory(entry)}
              isActive={category === entry}
            />
          ))}
        </nav>

        <ul className="mt-2 divide-y divide-foreground/[0.06]">
          {posts.map((post) => (
            <li key={post.slug}>
              <Link
                href={`${NEWS_PATH}/${post.slug}`}
                className="grid grid-cols-[7.5rem_7rem_1fr] items-baseline gap-4 py-5 transition-colors hover:bg-foreground/[0.02] sm:grid-cols-[8.5rem_8.5rem_1fr]"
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
                  <span className="block text-[16px] font-medium tracking-tight text-foreground">
                    {post.title}
                  </span>
                  <span className="mt-1 block text-[14px] leading-relaxed text-foreground/70">
                    {post.dek}
                  </span>
                </span>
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
        "rounded-md px-3 py-1.5 text-[14px] transition-colors",
        isActive
          ? "bg-foreground/[0.06] text-foreground"
          : "text-foreground/65 hover:bg-foreground/[0.04] hover:text-foreground"
      )}
      aria-current={isActive ? "page" : undefined}
    >
      {label}
    </Link>
  );
}
