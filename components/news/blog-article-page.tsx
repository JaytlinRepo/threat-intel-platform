import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { NewsChrome } from "@/components/news/news-chrome";
import { BlogArticleContent } from "@/components/news/blog-article-content";
import type { BlogPostView } from "@/lib/news/blog";
import { formatNewsCategory, newsIndexHref, type NewsTab } from "@/lib/news/posts";

export function BlogArticlePage({
  post,
  listCategory,
  fromDocs,
  canEdit,
}: {
  post: BlogPostView;
  listCategory: NewsTab | null;
  fromDocs: boolean;
  canEdit: boolean;
}) {
  const backHref = newsIndexHref({
    category: listCategory,
    fromDocs,
  });

  return (
    <NewsChrome fromDocs={fromDocs}>
      <main className="mx-auto w-full max-w-3xl px-6 py-12 lg:py-16">
        <p className="flex flex-wrap items-center justify-between gap-3 text-[14px]">
          <Link
            href={backHref}
            className="inline-flex items-center gap-2 text-foreground/70 transition-colors hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
            Back to News
            {listCategory ? ` · ${formatNewsCategory(listCategory)}` : ""}
          </Link>
          {canEdit ? (
            <Link
              href={`/news/blog/${post.slug}/edit`}
              className="rounded-full border border-foreground/25 px-4 py-1.5 text-[13px] text-foreground/80 transition-colors hover:border-foreground/50 hover:text-foreground"
            >
              Edit
            </Link>
          ) : null}
        </p>

        <div className="mt-8">
          <BlogArticleContent post={post} />
        </div>
      </main>
    </NewsChrome>
  );
}
