import { renderBlogMarkdown } from "@/lib/news/render-blog-markdown";
import type { BlogPostView } from "@/lib/news/blog";

export function BlogArticleBody({ post }: { post: BlogPostView }) {
  const html = renderBlogMarkdown(post.body);
  return (
    <div
      id="blog-article"
      className="mt-10 space-y-5"
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
