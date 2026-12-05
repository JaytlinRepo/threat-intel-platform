"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { BlogArticleContent } from "@/components/news/blog-article-content";
import { NewsChrome } from "@/components/news/news-chrome";
import { Button } from "@/components/ui/button";
import { publishBlogPostAction } from "@/lib/news/blog-actions";
import type { BlogPostView } from "@/lib/news/blog";
import {
  clearBlogReviewDraft,
  readBlogReviewDraft,
} from "@/lib/news/blog-review-draft";

function revivePost(post: BlogPostView): BlogPostView {
  return {
    ...post,
    publishedAt: post.publishedAt ? new Date(post.publishedAt) : null,
    createdAt: new Date(post.createdAt),
    updatedAt: new Date(post.updatedAt),
  };
}

export function BlogReviewScreen({ post }: { post: BlogPostView }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [isPublishing, setIsPublishing] = useState(false);
  const [preview, setPreview] = useState(() => revivePost(post));
  const isLive = Boolean(post.publishedAt);

  useEffect(() => {
    const next = revivePost(post);
    const pending = readBlogReviewDraft(post.slug);
    if (!pending || pending.postId !== post.id) {
      setPreview(next);
      return;
    }
    setPreview({ ...next, title: pending.title, body: pending.body });
  }, [post]);
  const editHref = `/news/blog/${post.slug}/edit`;

  async function handlePublish() {
    setIsPublishing(true);
    setError(null);
    try {
      const result = await publishBlogPostAction({
        postId: post.id,
        title: preview.title,
        body: preview.body,
      });
      if ("error" in result) {
        setError(result.error);
        return;
      }
      clearBlogReviewDraft(result.slug);
      router.push(`/news/${result.slug}`);
      router.refresh();
    } finally {
      setIsPublishing(false);
    }
  }

  return (
    <NewsChrome>
      <main className="mx-auto w-full max-w-3xl px-6 py-12 lg:py-16">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href={editHref}
            className="inline-flex items-center gap-2 text-[14px] text-foreground/70 transition-colors hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
            Back to edit
          </Link>
          <Button
            type="button"
            disabled={isPublishing}
            onClick={() => void handlePublish()}
          >
            {isPublishing
              ? "Publishing…"
              : isLive
                ? "Publish changes"
                : "Publish"}
          </Button>
        </div>

        <p className="mt-8 text-[12px] uppercase tracking-[0.14em] text-foreground/55">
          Review
        </p>
        <p className="mt-2 text-[15px] text-foreground/70">
          {isLive
            ? "This is how the update will look. It is not live until you publish."
            : "This is how the post will look. It is not live until you publish."}
        </p>
        {error ? (
          <p className="mt-4 text-[14px] text-red-400" role="alert">
            {error}
          </p>
        ) : null}

        <div className="mt-10">
          <BlogArticleContent post={preview} showShare={false} />
        </div>
      </main>
    </NewsChrome>
  );
}
