import Link from "next/link";
import { NewsChrome } from "@/components/news/news-chrome";

export function BlogForbidden() {
  return (
    <NewsChrome>
      <main className="mx-auto w-full max-w-xl px-6 py-16">
        <h1 className="text-[28px] font-medium tracking-[-0.02em] text-foreground">
          You don’t have access to write News posts
        </h1>
        <p className="mt-4 text-[15px] leading-relaxed text-foreground/70">
          This account isn’t flagged to publish on the Blog tab.
        </p>
        <p className="mt-8">
          <Link
            href="/news?category=blog"
            className="text-[14px] text-foreground/80 underline hover:text-foreground"
          >
            Back to Blog
          </Link>
        </p>
      </main>
    </NewsChrome>
  );
}
