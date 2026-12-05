"use client";

import Link from "next/link";
import { SOFT_TAB_STRIP_CLASS, softTabItemClass } from "@/components/design-system";
import {
  NEWS_TABS,
  formatNewsCategory,
  newsIndexHref,
  type NewsTab,
} from "@/lib/news/posts";

export function NewsCategoryTabs({
  category,
  fromDocs,
  canWrite = false,
}: {
  category: NewsTab | null;
  fromDocs: boolean;
  canWrite?: boolean;
}) {
  return (
    <div className="flex flex-col items-start gap-3">
      <nav aria-label="Filter by category" className={SOFT_TAB_STRIP_CLASS}>
        <Link
          href={newsIndexHref({ fromDocs })}
          aria-current={category === null ? "page" : undefined}
          className={softTabItemClass(category === null)}
        >
          All
        </Link>
        {NEWS_TABS.map((entry) => {
          const active = category === entry;
          return (
            <Link
              key={entry}
              href={newsIndexHref({ category: entry, fromDocs })}
              aria-current={active ? "page" : undefined}
              className={softTabItemClass(active)}
            >
              {formatNewsCategory(entry)}
            </Link>
          );
        })}
      </nav>
      {category === "blog" && canWrite ? (
        <Link
          href="/news/blog/new"
          className="inline-flex items-center rounded-full border border-foreground/25 bg-foreground px-4 py-1.5 text-[13px] font-medium text-background transition-colors hover:bg-foreground/90"
        >
          Write
        </Link>
      ) : null}
    </div>
  );
}
