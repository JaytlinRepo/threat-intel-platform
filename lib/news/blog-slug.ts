import { getNewsPost } from "@/lib/news/posts";

/** Path segments under `/news` that must never be a post slug. */
export const RESERVED_NEWS_SLUGS = new Set(["blog", "new", "assets"]);

export function slugifyBlogTitle(title: string): string {
  const slug = title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return slug || "post";
}

export function isCodeOrReservedNewsSlug(slug: string): boolean {
  if (!slug || RESERVED_NEWS_SLUGS.has(slug)) return true;
  return Boolean(getNewsPost(slug));
}
