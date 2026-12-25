/**
 * Public News Blog — platform-global posts (no tenant RLS).
 * Code-authored NEWS_POSTS stay in posts.ts; this is the CMS exception for the Blog tab.
 */

import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth/options";
import { isDatabaseConfigured } from "@/lib/db/config";
import { prisma } from "@/lib/db/client";
import { getDb } from "@/lib/db/transaction-context";
import { withAuthLookupContext } from "@/lib/db/tenant-context";
import { canPublishBlog } from "@/lib/news/blog-permissions";
import {
  isCodeOrReservedNewsSlug,
  slugifyBlogTitle,
} from "@/lib/news/blog-slug";

export const BLOG_CATEGORY = "blog" as const;

export type BlogPostView = {
  id: string;
  slug: string;
  title: string;
  dek: string;
  body: string;
  coverAssetId: string | null;
  authorUserId: string;
  authorName: string;
  publishedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

export type BlogPublisherGate =
  | { status: "unauthenticated" }
  | { status: "forbidden" }
  | { status: "ok"; userId: string; fullName: string };

function toView(row: {
  id: string;
  slug: string;
  title: string;
  dek: string;
  body: string;
  coverAssetId: string | null;
  authorUserId: string;
  authorName: string;
  publishedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}): BlogPostView {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    dek: row.dek,
    body: row.body,
    coverAssetId: row.coverAssetId,
    authorUserId: row.authorUserId,
    authorName: row.authorName,
    publishedAt: row.publishedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function blogDateKey(publishedAt: Date): string {
  return publishedAt.toISOString().slice(0, 10);
}

const BLOG_ASSET_IN_BODY = /\/api\/news\/blog\/assets\/([A-Za-z0-9_-]+)/;

/** Cover, or the first in-body asset — used as the share unfurl image. */
export function blogShareImagePath(
  post: Pick<BlogPostView, "coverAssetId" | "body">
): string | null {
  if (post.coverAssetId) {
    return `/api/news/blog/assets/${post.coverAssetId}`;
  }
  const match = BLOG_ASSET_IN_BODY.exec(post.body);
  return match ? `/api/news/blog/assets/${match[1]}` : null;
}

export async function listPublishedBlogPosts(): Promise<BlogPostView[]> {
  if (!isDatabaseConfigured()) return [];
  try {
    const rows = await prisma.blogPost.findMany({
      where: { publishedAt: { not: null } },
      orderBy: { publishedAt: "desc" },
    });
    return rows.map(toView);
  } catch (error) {
    console.error("[news] listPublishedBlogPosts failed:", error);
    return [];
  }
}

export async function getPublishedBlogPost(slug: string): Promise<BlogPostView | null> {
  if (!isDatabaseConfigured() || !slug) return null;
  try {
    const row = await prisma.blogPost.findFirst({
      where: { slug, publishedAt: { not: null } },
    });
    return row ? toView(row) : null;
  } catch (error) {
    console.error("[news] getPublishedBlogPost failed:", error);
    return null;
  }
}

export async function getBlogPostForEditor(
  slug: string,
  userId: string
): Promise<BlogPostView | null> {
  if (!isDatabaseConfigured() || !slug) return null;
  const row = await prisma.blogPost.findFirst({
    where: { slug, authorUserId: userId },
  });
  return row ? toView(row) : null;
}

export async function loadBlogPublisher(userId: string): Promise<{
  userId: string;
  fullName: string;
  canPublishBlog: boolean;
} | null> {
  if (!isDatabaseConfigured()) return null;
  return withAuthLookupContext(userId, async () => {
    const row = await getDb().user.findFirst({
      where: { id: userId },
      select: { id: true, fullName: true, canPublishBlog: true },
    });
    if (!row) return null;
    return {
      userId: row.id,
      fullName: row.fullName,
      canPublishBlog: canPublishBlog(row),
    };
  });
}

export async function requireBlogPublisher(): Promise<BlogPublisherGate> {
  const session = await getServerSession(authOptions);
  if (!session?.userId) return { status: "unauthenticated" };
  const publisher = await loadBlogPublisher(session.userId);
  const allowed =
    session.canPublishBlog === true || publisher?.canPublishBlog === true;
  if (!allowed) return { status: "forbidden" };
  const fullName =
    publisher?.fullName?.trim() || session.user?.name?.trim() || "Author";
  return { status: "ok", userId: session.userId, fullName };
}

export async function sessionCanPublishBlog(): Promise<boolean> {
  const session = await getServerSession(authOptions);
  if (!session?.userId) return false;
  if (session.canPublishBlog === true) return true;
  const publisher = await loadBlogPublisher(session.userId);
  return publisher?.canPublishBlog === true;
}

export async function allocateBlogSlug(
  title: string,
  excludePostId?: string
): Promise<string> {
  const base = slugifyBlogTitle(title);
  for (let attempt = 0; attempt < 50; attempt += 1) {
    const candidate = attempt === 0 ? base : `${base.slice(0, 76)}-${attempt + 1}`;
    if (isCodeOrReservedNewsSlug(candidate)) continue;
    const existing = await prisma.blogPost.findUnique({
      where: { slug: candidate },
      select: { id: true },
    });
    if (!existing || existing.id === excludePostId) return candidate;
  }
  return `${base.slice(0, 60)}-${Date.now().toString(36)}`;
}
