"use client";

import Link from "next/link";
import { SOFT_TAB_STRIP_CLASS, softTabItemClass } from "@/components/design-system";
import {
  NEWS_CATEGORIES,
  formatNewsCategory,
  newsIndexHref,
  type NewsCategory,
} from "@/lib/news/posts";

export function NewsCategoryTabs({
  category,
  fromDocs,
}: {
  category: NewsCategory | null;
  fromDocs: boolean;
}) {
  return (
    <nav aria-label="Filter by category" className={SOFT_TAB_STRIP_CLASS}>
      <Link
        href={newsIndexHref({ fromDocs })}
        aria-current={category === null ? "page" : undefined}
        className={softTabItemClass(category === null)}
      >
        All
      </Link>
      {NEWS_CATEGORIES.map((entry) => {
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
  );
}
