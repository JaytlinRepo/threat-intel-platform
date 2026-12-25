import { BRAND_NAME } from "@/lib/brand-constants";
import { blogShareImagePath, getPublishedBlogPost } from "@/lib/news/blog";
import { formatNewsCategory, getNewsPost } from "@/lib/news/posts";
import { getDocsSharePage, normalizeSharePath } from "@/lib/share/docs-pages";

export type ShareSurface = "news" | "blog" | "docs";

export type SharePage = {
  path: string;
  title: string;
  dek: string;
  surface: ShareSurface;
  eyebrow: string;
  imagePath?: string;
};

export function isShareablePublicPath(path: string): boolean {
  if (!path.startsWith("/") || path.startsWith("//")) return false;
  if (path.includes("://") || path.includes("\\") || path.includes("@")) return false;
  const normalized = normalizeSharePath(path);
  return (
    normalized === "/news" ||
    normalized.startsWith("/news/") ||
    normalized === "/docs" ||
    normalized.startsWith("/docs/")
  );
}

/** Preview-image copy: release notes share the generic Releases card. */
export function shareOgCardCopy(page: SharePage): {
  title: string;
  dek: string;
  eyebrow: string;
} {
  if (page.path === "/docs/releases" || page.path.startsWith("/docs/releases/")) {
    const index = getDocsSharePage("/docs/releases");
    return {
      title: index?.title ?? page.title,
      dek: index?.dek ?? page.dek,
      eyebrow: "Releases",
    };
  }
  return { title: page.title, dek: page.dek, eyebrow: page.eyebrow };
}

export async function resolveSharePage(rawPath: string): Promise<SharePage | null> {
  if (!isShareablePublicPath(rawPath)) return null;
  const path = normalizeSharePath(rawPath);

  if (path === "/news") {
    return {
      path,
      title: `News`,
      dek: `Features, capabilities, walkthroughs, direction, and blog from ${BRAND_NAME}.`,
      surface: "news",
      eyebrow: "News",
    };
  }

  if (path.startsWith("/news/")) {
    const slug = path.slice("/news/".length);
    if (!slug || slug.includes("/")) return null;
    const code = getNewsPost(slug);
    if (code) {
      return {
        path,
        title: code.title,
        dek: code.dek,
        surface: "news",
        eyebrow: formatNewsCategory(code.category),
      };
    }
    const blog = await getPublishedBlogPost(slug);
    if (!blog) return null;
    return {
      path,
      title: blog.title,
      dek: blog.dek || blog.title,
      surface: "blog",
      eyebrow: "Blog",
      imagePath: blogShareImagePath(blog) ?? undefined,
    };
  }

  const docs = getDocsSharePage(path);
  if (!docs) return null;
  return {
    path: docs.path,
    title: docs.title,
    dek: docs.dek,
    surface: "docs",
    eyebrow:
      path === "/docs/releases" || path.startsWith("/docs/releases/")
        ? "Releases"
        : "Documentation",
  };
}
