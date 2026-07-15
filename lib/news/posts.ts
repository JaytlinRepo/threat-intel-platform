/**
 * Public Product News / Learn catalog for `/news`.
 * Longer-form capability and direction pieces — not the Releases changelog.
 * Newest first. Edit this file when shipping a story; no CMS in this pass.
 */

export const NEWS_PATH = "/news";

export const NEWS_CATEGORIES = [
  "feature",
  "capability",
  "walkthrough",
  "direction",
] as const;

export type NewsCategory = (typeof NEWS_CATEGORIES)[number];

export type NewsPostLink = {
  href: string;
  label: string;
};

export type NewsPost = {
  slug: string;
  date: string;
  category: NewsCategory;
  title: string;
  dek: string;
  body: string[];
  highlights?: string[];
  links?: NewsPostLink[];
};

/** Operator-authored posts go here (newest first). Empty until the first story ships. */
export const NEWS_POSTS: readonly NewsPost[] = [];

export function isNewsCategory(value: string): value is NewsCategory {
  return (NEWS_CATEGORIES as readonly string[]).includes(value);
}

/** Newest-first catalog (stable order of NEWS_POSTS). */
export function listNewsPosts(): readonly NewsPost[] {
  return NEWS_POSTS;
}

export function getNewsPost(slug: string): NewsPost | undefined {
  return NEWS_POSTS.find((post) => post.slug === slug);
}

export function listNewsByCategory(category: NewsCategory): readonly NewsPost[] {
  return NEWS_POSTS.filter((post) => post.category === category);
}

export function formatNewsDate(isoDate: string): string {
  const [year, month, day] = isoDate.split("-").map((part) => Number(part));
  if (!year || !month || !day) return isoDate;
  const date = new Date(Date.UTC(year, month - 1, day));
  return new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(date);
}

export function formatNewsCategory(category: NewsCategory): string {
  switch (category) {
    case "feature":
      return "Feature";
    case "capability":
      return "Capability";
    case "walkthrough":
      return "Walkthrough";
    case "direction":
      return "Direction";
  }
}
