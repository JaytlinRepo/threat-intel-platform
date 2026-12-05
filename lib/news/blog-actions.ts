"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db/client";
import { isDatabaseConfigured } from "@/lib/db/config";
import { allocateBlogSlug, requireBlogPublisher } from "@/lib/news/blog";

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
]);

export type BlogActionResult =
  | { error: string }
  | { slug: string; postId: string };

async function requirePublisherOrError(): Promise<
  { error: string } | { userId: string; fullName: string }
> {
  if (!isDatabaseConfigured()) {
    return { error: "Publishing is unavailable right now." };
  }
  const gate = await requireBlogPublisher();
  if (gate.status === "unauthenticated") {
    return { error: "Sign in required" };
  }
  if (gate.status === "forbidden") {
    return { error: "You don’t have permission to publish blog posts." };
  }
  return { userId: gate.userId, fullName: gate.fullName };
}

export async function saveBlogDraftAction(input: {
  postId?: string;
  title: string;
  body: string;
}): Promise<BlogActionResult> {
  return writeBlogPost(input, "draft");
}

export async function publishBlogPostAction(input: {
  postId?: string;
  title: string;
  body: string;
}): Promise<BlogActionResult> {
  return writeBlogPost(input, "publish");
}

async function writeBlogPost(
  input: { postId?: string; title: string; body: string },
  mode: "draft" | "publish"
): Promise<BlogActionResult> {
  const publisher = await requirePublisherOrError();
  if ("error" in publisher) return publisher;

  const title = input.title.trim();
  const body = input.body;
  if (!title) return { error: "Title is required." };
  if (!body.trim()) return { error: "Body is required." };

  try {
    if (input.postId) {
      return await writeExistingPost({
        postId: input.postId,
        title,
        body,
        mode,
        publisher,
      });
    }
    return await createPost({ title, body, mode, publisher });
  } catch (error) {
    console.error(`[news] writeBlogPost (${mode}) failed:`, error);
    return {
      error:
        mode === "publish"
          ? "Couldn’t publish this post. Try again."
          : "Couldn’t save this draft. Try again.",
    };
  }
}

async function writeExistingPost({
  postId,
  title,
  body,
  mode,
  publisher,
}: {
  postId: string;
  title: string;
  body: string;
  mode: "draft" | "publish";
  publisher: { userId: string; fullName: string };
}): Promise<BlogActionResult> {
  const row = await prisma.blogPost.findFirst({
    where: { id: postId, authorUserId: publisher.userId },
  });
  if (!row) return { error: "Post not found." };

  if (mode === "draft" && row.publishedAt) {
    return { slug: row.slug, postId: row.id };
  }

  const slug = row.publishedAt
    ? row.slug
    : await allocateBlogSlug(title, row.id);
  const publishedAt =
    mode === "publish" ? (row.publishedAt ?? new Date()) : row.publishedAt;

  await prisma.blogPost.update({
    where: { id: row.id },
    data: {
      title,
      dek: "",
      body,
      slug,
      authorName: publisher.fullName,
      publishedAt,
    },
  });
  if (mode === "publish") revalidateNews(slug);
  return { slug, postId: row.id };
}

async function createPost({
  title,
  body,
  mode,
  publisher,
}: {
  title: string;
  body: string;
  mode: "draft" | "publish";
  publisher: { userId: string; fullName: string };
}): Promise<BlogActionResult> {
  const slug = await allocateBlogSlug(title);
  const created = await prisma.blogPost.create({
    data: {
      slug,
      title,
      dek: "",
      body,
      authorUserId: publisher.userId,
      authorName: publisher.fullName,
      publishedAt: mode === "publish" ? new Date() : null,
    },
  });
  if (mode === "publish") revalidateNews(created.slug);
  return { slug: created.slug, postId: created.id };
}

export async function uploadBlogImageAction(formData: FormData): Promise<
  | { error: string }
  | { url: string; alt: string; postId: string; slug: string }
> {
  const publisher = await requirePublisherOrError();
  if ("error" in publisher) return publisher;

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { error: "Choose a jpeg, png, gif, or webp image." };
  }
  if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
    return { error: "Images must be jpeg, png, gif, or webp." };
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return { error: "Images must be 5 MB or smaller." };
  }

  const title = String(formData.get("title") ?? "").trim() || "Untitled";
  const alt = String(formData.get("alt") ?? "").trim() || file.name.replace(/\.[^.]+$/, "");
  const existingPostId = String(formData.get("postId") ?? "").trim() || undefined;

  try {
    const bytes = Buffer.from(await file.arrayBuffer());
    let postId = existingPostId;
    let slug: string;

    if (postId) {
      const row = await prisma.blogPost.findFirst({
        where: { id: postId, authorUserId: publisher.userId },
        select: { id: true, slug: true },
      });
      if (!row) return { error: "Post not found." };
      slug = row.slug;
    } else {
      slug = await allocateBlogSlug(title);
      const created = await prisma.blogPost.create({
        data: {
          slug,
          title,
          dek: "",
          body: "",
          authorUserId: publisher.userId,
          authorName: publisher.fullName,
          publishedAt: null,
        },
      });
      postId = created.id;
    }

    const asset = await prisma.blogAsset.create({
      data: {
        postId,
        contentType: file.type,
        bytes,
        alt,
      },
    });

    const post = await prisma.blogPost.findUnique({
      where: { id: postId },
      select: { coverAssetId: true },
    });
    if (post && !post.coverAssetId) {
      await prisma.blogPost.update({
        where: { id: postId },
        data: { coverAssetId: asset.id },
      });
    }

    return {
      url: `/api/news/blog/assets/${asset.id}`,
      alt,
      postId,
      slug,
    };
  } catch (error) {
    console.error("[news] uploadBlogImageAction failed:", error);
    return { error: "Couldn’t upload that image. Try again." };
  }
}

function revalidateNews(slug: string) {
  revalidatePath("/news");
  revalidatePath(`/news/${slug}`);
}
