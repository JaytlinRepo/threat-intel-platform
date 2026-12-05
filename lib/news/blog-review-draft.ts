/**
 * Pending composer payload for the pre-publish review page.
 * Lives in sessionStorage so a live post is not rewritten until confirm.
 */

export const BLOG_REVIEW_DRAFT_PREFIX = "intellescope.news.blog.review:";

export type BlogReviewDraft = {
  postId: string;
  title: string;
  body: string;
};

export function blogReviewDraftKey(slug: string): string {
  return `${BLOG_REVIEW_DRAFT_PREFIX}${slug}`;
}

export function parseBlogReviewDraft(raw: string | null): BlogReviewDraft | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    const record = parsed as Record<string, unknown>;
    if (typeof record.postId !== "string" || !record.postId) return null;
    if (typeof record.title !== "string" || !record.title.trim()) return null;
    if (typeof record.body !== "string" || !record.body.trim()) return null;
    return {
      postId: record.postId,
      title: record.title,
      body: record.body,
    };
  } catch {
    return null;
  }
}

export function readBlogReviewDraft(slug: string): BlogReviewDraft | null {
  if (typeof window === "undefined") return null;
  return parseBlogReviewDraft(window.sessionStorage.getItem(blogReviewDraftKey(slug)));
}

export function writeBlogReviewDraft(slug: string, draft: BlogReviewDraft): void {
  if (typeof window === "undefined") return;
  window.sessionStorage.setItem(blogReviewDraftKey(slug), JSON.stringify(draft));
}

export function clearBlogReviewDraft(slug: string): void {
  if (typeof window === "undefined") return;
  window.sessionStorage.removeItem(blogReviewDraftKey(slug));
}
