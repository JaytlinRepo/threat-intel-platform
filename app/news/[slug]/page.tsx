import { Fragment } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { NewsChrome } from "@/components/news/news-chrome";
import { BRAND_NAME } from "@/lib/brand";
import {
  NEWS_PATH,
  formatNewsCategory,
  formatNewsDate,
  getNewsPost,
  listNewsPosts,
} from "@/lib/news/posts";

type NewsSlugParams = { slug: string };

export function generateStaticParams(): NewsSlugParams[] {
  return listNewsPosts().map((post) => ({ slug: post.slug }));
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
  return {
    title: `${post.title} · News · ${BRAND_NAME}`,
    description: post.dek,
  };
}

export default function NewsArticlePage({ params }: { params: NewsSlugParams }) {
  const post = getNewsPost(params.slug);
  if (!post) notFound();

  return (
    <NewsChrome>
      <main className="mx-auto w-full max-w-3xl px-6 py-12 lg:py-16">
        <p className="text-[13px]">
          <Link href={NEWS_PATH} className="text-foreground/70 hover:text-foreground">
            ← News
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
          <h1 className="text-3xl font-medium tracking-[-0.02em] text-foreground md:text-4xl">
            {post.title}
          </h1>
          <p className="text-[17px] leading-relaxed text-foreground/75">{post.dek}</p>
        </header>

        {post.heroImage ? (
          <figure className="mt-10 overflow-hidden rounded-xl border border-foreground/10 bg-foreground/[0.02]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={post.heroImage.src}
              alt={post.heroImage.alt}
              className="aspect-[2/1] w-full object-cover"
              loading="lazy"
            />
            {post.heroImage.caption ? (
              <figcaption className="px-4 py-2 text-[12px] text-foreground/55">
                {post.heroImage.caption}
              </figcaption>
            ) : null}
          </figure>
        ) : null}

        <div className="mt-10 space-y-5">
          {post.body.map((paragraph, index) => (
            <Fragment key={paragraph.slice(0, 48)}>
              <p className="text-[15px] leading-relaxed text-foreground/80">{paragraph}</p>
              {post.inlineImage && index === 1 ? (
                <figure className="overflow-hidden rounded-xl border border-foreground/10 bg-foreground/[0.02]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={post.inlineImage.src}
                    alt={post.inlineImage.alt}
                    className="aspect-[2/1] w-full object-cover"
                    loading="lazy"
                  />
                  {post.inlineImage.caption ? (
                    <figcaption className="px-4 py-2 text-[12px] text-foreground/55">
                      {post.inlineImage.caption}
                    </figcaption>
                  ) : null}
                </figure>
              ) : null}
            </Fragment>
          ))}
        </div>

        {post.highlights && post.highlights.length > 0 ? (
          <ul className="mt-10 space-y-2 border-t border-foreground/10 pt-8">
            {post.highlights.map((highlight) => (
              <li
                key={highlight}
                className="flex gap-2 text-[14px] leading-relaxed text-foreground/75"
              >
                <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-primary/45" />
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
                className="text-foreground/80 underline hover:text-foreground"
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
