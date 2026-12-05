import {
  blogDateKey,
  listPublishedBlogPosts,
  type BlogPostView,
} from "@/lib/news/blog";
import {
  isNewsCategory,
  listNewsByCategory,
  listNewsPosts,
  type NewsPost,
  type NewsTab,
} from "@/lib/news/posts";

export type NewsFeedItem = {
  slug: string;
  date: string;
  sortKey: string;
  category: NewsTab;
  title: string;
  dek: string;
};

function fromCodePost(post: NewsPost): NewsFeedItem {
  return {
    slug: post.slug,
    date: post.date,
    sortKey: `${post.date}T00:00:00.000Z`,
    category: post.category,
    title: post.title,
    dek: post.dek,
  };
}

function fromBlogPost(post: BlogPostView): NewsFeedItem {
  const publishedAt = post.publishedAt ?? post.createdAt;
  return {
    slug: post.slug,
    date: blogDateKey(publishedAt),
    sortKey: publishedAt.toISOString(),
    category: "blog",
    title: post.title,
    dek: post.dek,
  };
}

export async function listNewsFeed(tab: NewsTab | null): Promise<NewsFeedItem[]> {
  if (tab === "blog") {
    const blog = await listPublishedBlogPosts();
    return blog.map(fromBlogPost);
  }
  if (tab && isNewsCategory(tab)) {
    return listNewsByCategory(tab).map(fromCodePost);
  }
  const blog = await listPublishedBlogPosts();
  return [...listNewsPosts().map(fromCodePost), ...blog.map(fromBlogPost)].sort(
    (a, b) => b.sortKey.localeCompare(a.sortKey)
  );
}
