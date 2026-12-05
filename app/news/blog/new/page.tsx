import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { BlogComposer } from "@/components/news/blog-composer";
import { BlogForbidden } from "@/components/news/blog-forbidden";
import { NewsChrome } from "@/components/news/news-chrome";
import { requireBlogPublisher } from "@/lib/news/blog";
import { newsIndexHref } from "@/lib/news/posts";

export const dynamic = "force-dynamic";

export default async function NewBlogPostPage() {
  const gate = await requireBlogPublisher();
  if (gate.status === "unauthenticated") {
    redirect("/login?callbackUrl=/news/blog/new");
  }
  if (gate.status === "forbidden") {
    return <BlogForbidden />;
  }

  return (
    <NewsChrome>
      <main className="mx-auto w-full max-w-3xl px-6 py-12 lg:py-16">
        <p className="text-[14px]">
          <Link
            href={newsIndexHref({ category: "blog" })}
            className="inline-flex items-center gap-2 text-foreground/70 transition-colors hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
            Back to Blog
          </Link>
        </p>
        <h1 className="mt-8 text-[32px] font-medium tracking-[-0.025em] text-foreground">
          Write
        </h1>
        <p className="mt-2 text-[15px] text-foreground/70">
          Review the article, then publish to the public News Blog tab.
        </p>
        <div className="mt-8">
          <BlogComposer />
        </div>
      </main>
    </NewsChrome>
  );
}
