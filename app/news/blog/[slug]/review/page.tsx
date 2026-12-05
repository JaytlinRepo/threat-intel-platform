import { notFound, redirect } from "next/navigation";
import { BlogForbidden } from "@/components/news/blog-forbidden";
import { BlogReviewScreen } from "@/components/news/blog-review-screen";
import { getBlogPostForEditor, requireBlogPublisher } from "@/lib/news/blog";

export const dynamic = "force-dynamic";

export default async function ReviewBlogPostPage({
  params,
}: {
  params: { slug: string };
}) {
  const gate = await requireBlogPublisher();
  if (gate.status === "unauthenticated") {
    redirect(`/login?callbackUrl=/news/blog/${params.slug}/review`);
  }
  if (gate.status === "forbidden") {
    return <BlogForbidden />;
  }

  const post = await getBlogPostForEditor(params.slug, gate.userId);
  if (!post) notFound();

  return <BlogReviewScreen post={post} />;
}
