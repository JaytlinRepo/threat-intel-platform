import { Fragment } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { NewsChrome } from "@/components/news/news-chrome";
import { CopyLinkButton } from "@/components/news/copy-link-button";
import { BRAND_APP_URL, BRAND_NAME, BRAND_X_HANDLE } from "@/lib/brand";
import {
  formatNewsCategory,
  formatNewsDate,
  getNewsPost,
  isNewsCategory,
  listNewsPosts,
  newsIndexHref,
} from "@/lib/news/posts";

type NewsSlugParams = { slug: string };

export function generateStaticParams(): NewsSlugParams[] {
  return listNewsPosts().map((post) => ({ slug: post.slug }));
}

/** Absolute canonical URL for a post — the shareable permalink. */
function newsPostUrl(slug: string): string {
  return `${BRAND_APP_URL}/news/${slug}`;
}

export function generateMetadata({
  params,
}: {
  params: NewsSlugParams;
}): Metadata {
  const post = getNewsPost(params.slug);
  if (!post) {
    return { title: `News · ${BRAND_NAME}` };
  }
  const canonical = `/news/${post.slug}`;
  const ogImage = post.heroImage
    ? [{ url: post.heroImage.src, alt: post.heroImage.alt }]
    : undefined;
  return {
    metadataBase: new URL(BRAND_APP_URL),
    title: `${post.title} · News · ${BRAND_NAME}`,
    description: post.dek,
    alternates: { canonical },
    openGraph: {
      type: "article",
      title: post.title,
      description: post.dek,
      url: canonical,
      siteName: BRAND_NAME,
      publishedTime: post.date,
      images: ogImage,
    },
    twitter: {
      card: "summary_large_image",
      title: post.title,
      description: post.dek,
      site: `@${BRAND_X_HANDLE}`,
      creator: `@${BRAND_X_HANDLE}`,
      images: post.heroImage ? [post.heroImage.src] : undefined,
    },
  };
}

export default function NewsArticlePage({
  params,
  searchParams,
}: {
  params: NewsSlugParams;
  searchParams?: { from?: string | string[]; category?: string | string[] };
}) {
  const post = getNewsPost(params.slug);
  if (!post) notFound();

  const fromRaw = searchParams?.from;
  const fromDocs = (Array.isArray(fromRaw) ? fromRaw[0] : fromRaw) === "docs";
  const categoryRaw = Array.isArray(searchParams?.category)
    ? searchParams?.category[0]
    : searchParams?.category;
  const listCategory =
    categoryRaw && isNewsCategory(categoryRaw) ? categoryRaw : null;
  const backHref = newsIndexHref({
    category: listCategory,
    fromDocs,
  });

  return (
    <NewsChrome>
      <main className="mx-auto w-full max-w-3xl px-6 py-12 lg:py-16">
        <p className="text-[14px]">
          <Link
            href={backHref}
            className="inline-flex items-center gap-2 text-foreground/70 transition-colors hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
            Back to News
            {listCategory ? ` · ${formatNewsCategory(listCategory)}` : ""}
          </Link>
        </p>

        <header className="mt-8 space-y-4 border-b border-foreground/10 pb-8">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px]">
            <time
              dateTime={post.date}
              className="font-mono tabular-nums text-foreground/55"
            >
              {formatNewsDate(post.date)}
            </time>
            <span className="text-foreground/55">·</span>
            <span className="uppercase tracking-[0.14em] text-foreground/55">
              {formatNewsCategory(post.category)}
            </span>
          </div>
          <h1 className="text-[32px] font-medium leading-[1.1] tracking-[-0.025em] text-foreground md:text-[40px]">
            {post.title}
          </h1>
          <p className="text-[17px] leading-relaxed text-foreground/75">{post.dek}</p>
          <div className="pt-1">
            <CopyLinkButton url={newsPostUrl(post.slug)} />
          </div>
        </header>

        {post.heroImage ? (
          <figure className="mt-10 overflow-hidden rounded-2xl border border-foreground/[0.08] bg-gradient-to-b from-foreground/[0.03] to-transparent shadow-[0_10px_28px_-22px_hsl(var(--brand-magenta)/0.18)]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={post.heroImage.src}
              alt={post.heroImage.alt}
              className="aspect-[2/1] w-full object-cover"
              loading="lazy"
            />
            {post.heroImage.caption ? (
              <figcaption className="border-t border-foreground/10 px-4 py-2.5 text-[12px] text-foreground/55">
                {post.heroImage.caption}
              </figcaption>
            ) : null}
          </figure>
        ) : null}

        {post.sections && post.sections.length > 0 ? (
          <div className="mt-10 space-y-5">
            {post.sections.map((block, index) => {
              if (block.kind === "heading") {
                return (
                  <h2
                    key={`h-${index}`}
                    className="pt-4 text-[22px] font-medium leading-snug tracking-[-0.02em] text-foreground md:text-[26px]"
                  >
                    {block.text}
                  </h2>
                );
              }
              if (block.kind === "paragraph") {
                return (
                  <p
                    key={`p-${index}`}
                    className="text-[15px] leading-relaxed text-foreground/80"
                  >
                    {block.text}
                  </p>
                );
              }
              if (block.kind === "image") {
                return (
                  <figure
                    key={`i-${index}`}
                    className="overflow-hidden rounded-2xl border border-foreground/[0.08] bg-gradient-to-b from-foreground/[0.03] to-transparent shadow-[0_10px_28px_-22px_hsl(var(--brand-magenta)/0.18)]"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={block.image.src}
                      alt={block.image.alt}
                      className="aspect-[2/1] w-full object-cover"
                      loading="lazy"
                    />
                    {block.image.caption ? (
                      <figcaption className="border-t border-foreground/10 px-4 py-2.5 text-[12px] text-foreground/55">
                        {block.image.caption}
                      </figcaption>
                    ) : null}
                  </figure>
                );
              }
              // block.kind === "table"
              return (
                <figure key={`t-${index}`} className="my-2">
                  <div className="overflow-x-auto rounded-2xl border border-foreground/[0.08]">
                    <table className="w-full border-collapse text-[14px]">
                      <thead>
                        <tr className="border-b border-foreground/10 bg-foreground/[0.03]">
                          {block.columns.map((col, ci) => (
                            <th
                              key={ci}
                              className={`px-4 py-2.5 font-medium text-foreground/70 ${
                                block.rowHeader && ci === 0 ? "text-left" : "text-right first:text-left"
                              }`}
                            >
                              {col}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {block.rows.map((row, ri) => (
                          <tr
                            key={ri}
                            className="border-b border-foreground/[0.06] last:border-0"
                          >
                            {row.map((cell, ci) => (
                              <td
                                key={ci}
                                className={`px-4 py-2.5 ${
                                  ci === 0
                                    ? "text-left font-medium text-foreground/80"
                                    : "text-right tabular-nums text-foreground/70"
                                }`}
                              >
                                {cell}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {block.caption ? (
                    <figcaption className="mt-2 px-1 text-[12px] text-foreground/55">
                      {block.caption}
                    </figcaption>
                  ) : null}
                </figure>
              );
            })}
          </div>
        ) : post.body && post.body.length > 0 ? (
          <div className="mt-10 space-y-5">
            {post.body.map((paragraph, index) => (
              <Fragment key={paragraph.slice(0, 48)}>
                <p className="text-[15px] leading-relaxed text-foreground/80">{paragraph}</p>
                {post.inlineImage && index === 1 ? (
                  <figure className="overflow-hidden rounded-2xl border border-foreground/[0.08] bg-gradient-to-b from-foreground/[0.03] to-transparent shadow-[0_10px_28px_-22px_hsl(var(--brand-magenta)/0.18)]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={post.inlineImage.src}
                      alt={post.inlineImage.alt}
                      className="aspect-[2/1] w-full object-cover"
                      loading="lazy"
                    />
                    {post.inlineImage.caption ? (
                      <figcaption className="border-t border-foreground/10 px-4 py-2.5 text-[12px] text-foreground/55">
                        {post.inlineImage.caption}
                      </figcaption>
                    ) : null}
                  </figure>
                ) : null}
              </Fragment>
            ))}
          </div>
        ) : null}

        {post.highlights && post.highlights.length > 0 ? (
          <ul className="mt-10 space-y-3 rounded-2xl border border-foreground/[0.08] bg-gradient-to-b from-foreground/[0.03] to-transparent p-5 shadow-[0_10px_28px_-22px_hsl(var(--brand-magenta)/0.18)]">
            {post.highlights.map((highlight) => (
              <li
                key={highlight}
                className="flex gap-2.5 text-[14px] leading-relaxed text-foreground/75"
              >
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#0B1018] dark:bg-[#D6D8D8]" />
                <span>{highlight}</span>
              </li>
            ))}
          </ul>
        ) : null}

        {post.links && post.links.length > 0 ? (
          <p className="mt-8 flex flex-wrap gap-x-4 gap-y-2 text-[14px]">
            {post.links.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="rounded-full border border-foreground/25 px-4 py-2 text-foreground/80 transition-colors hover:border-foreground/50 hover:text-foreground"
              >
                {link.label}
              </Link>
            ))}
          </p>
        ) : null}
      </main>
    </NewsChrome>
  );
}
