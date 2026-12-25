import { BlogArticleBody } from "@/components/news/blog-article-body";
import { BlogChapterNav } from "@/components/news/blog-chapter-nav";
import { ContentWatermark } from "@/components/share/content-watermark";
import { ShareBar } from "@/components/share/share-bar";
import type { BlogPostView } from "@/lib/news/blog";
import { listBlogChapters } from "@/lib/news/render-blog-markdown";
import { formatNewsDate } from "@/lib/news/posts";

export function BlogArticleContent({
  post,
  showShare = true,
}: {
  post: BlogPostView;
  showShare?: boolean;
}) {
  const published = post.publishedAt ?? post.createdAt;
  const date = published.toISOString().slice(0, 10);
  const chapters = listBlogChapters(post.body);
  const coverUrl = post.coverAssetId
    ? `/api/news/blog/assets/${post.coverAssetId}`
    : null;

  return (
    <>
      <header className="space-y-4 border-b border-foreground/10 pb-8">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px]">
          <time
            dateTime={date}
            className="font-mono tabular-nums text-foreground/55"
          >
            {formatNewsDate(date)}
          </time>
          <span className="text-foreground/55">·</span>
          <span className="uppercase tracking-[0.14em] text-foreground/55">
            Blog
          </span>
          <span className="text-foreground/55">·</span>
          <span className="text-foreground/70">{post.authorName}</span>
        </div>
        <h1 className="text-[32px] font-medium leading-[1.1] tracking-[-0.025em] text-foreground md:text-[40px]">
          {post.title}
        </h1>
        {post.dek ? (
          <p className="text-[17px] leading-relaxed text-foreground/75">{post.dek}</p>
        ) : null}
      </header>

      <BlogChapterNav chapters={chapters} targetId="blog-article" />

      {coverUrl && !post.body.includes(coverUrl) ? (
        <figure className="mt-10 overflow-hidden rounded-2xl border border-foreground/[0.08] bg-gradient-to-b from-foreground/[0.03] to-transparent shadow-[0_10px_28px_-22px_hsl(var(--brand-magenta)/0.18)]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={coverUrl}
            alt=""
            className="aspect-[2/1] w-full object-cover"
            loading="lazy"
          />
        </figure>
      ) : null}

      <BlogArticleBody post={post} />
      {showShare ? (
        <div className="mt-10">
          <ShareBar
            path={`/news/${post.slug}`}
            title={post.title}
            text={post.dek || post.title}
          />
        </div>
      ) : null}
      <ContentWatermark />
    </>
  );
}
