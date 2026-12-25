"use client";

import { useEffect, useRef, type MouseEvent } from "react";
import { scrollElementInAnchorRoot } from "@/components/shell/anchor-scroll";
import type { BlogChapter } from "@/lib/news/render-blog-markdown";
import { cn } from "@/lib/utils";

export function BlogChapterNav({
  chapters,
  minCount = 2,
  className,
  targetId,
  matchOrder = false,
}: {
  chapters: BlogChapter[];
  /** Hide the card until the article has this many sections. */
  minCount?: number;
  className?: string;
  /** Limit the jump to headings inside this element. */
  targetId?: string;
  /**
   * Jump by heading position instead of id. The write editor's live DOM
   * does not restamp ids on every keystroke.
   */
  matchOrder?: boolean;
}) {
  const chaptersRef = useRef(chapters);
  chaptersRef.current = chapters;

  useEffect(() => {
    if (matchOrder) return;
    const id = decodeURIComponent(window.location.hash.replace(/^#/, ""));
    if (!id) return;
    const index = chaptersRef.current.findIndex((chapter) => chapter.id === id);
    if (index < 0) return;
    const heading = chapterElement(id, index, targetId, false);
    if (heading) scrollElementInAnchorRoot(heading, "auto");
  }, [matchOrder, targetId]);

  if (chapters.length < minCount) return null;

  return (
    <nav
      aria-label="On this page"
      className={cn(
        "mt-10 rounded-2xl border border-foreground/15 px-6 py-6",
        className
      )}
    >
      <p className="text-[16px] font-semibold tracking-[-0.01em] text-foreground">
        On this page
      </p>
      <ol className="mt-4 list-decimal space-y-3 pl-5 marker:text-blue-600 dark:marker:text-blue-400">
        {groupChapters(chapters).map((group) => (
          <li key={group.heading.id}>
            <ChapterLink
              chapter={group.heading}
              index={group.headingIndex}
              targetId={targetId}
              matchOrder={matchOrder}
            />
            {group.children.length > 0 ? (
              <ul className="mt-3 list-disc space-y-3 pl-5 marker:text-blue-600 dark:marker:text-blue-400">
                {group.children.map((child) => (
                  <li key={child.chapter.id}>
                    <ChapterLink
                      chapter={child.chapter}
                      index={child.index}
                      targetId={targetId}
                      matchOrder={matchOrder}
                    />
                  </li>
                ))}
              </ul>
            ) : null}
          </li>
        ))}
      </ol>
    </nav>
  );
}

function groupChapters(chapters: BlogChapter[]): {
  heading: BlogChapter;
  headingIndex: number;
  children: { chapter: BlogChapter; index: number }[];
}[] {
  const groups: {
    heading: BlogChapter;
    headingIndex: number;
    children: { chapter: BlogChapter; index: number }[];
  }[] = [];
  chapters.forEach((chapter, index) => {
    if (chapter.level === 2 || groups.length === 0) {
      groups.push({ heading: chapter, headingIndex: index, children: [] });
      return;
    }
    groups[groups.length - 1]!.children.push({ chapter, index });
  });
  return groups;
}

function ChapterLink({
  chapter,
  index,
  targetId,
  matchOrder,
}: {
  chapter: BlogChapter;
  index: number;
  targetId: string | undefined;
  matchOrder: boolean;
}) {
  return (
    <a
      href={`#${chapter.id}`}
      onClick={(event) =>
        jumpToChapter(event, chapter.id, index, targetId, matchOrder)
      }
      className="text-[15px] leading-snug text-blue-600 transition-colors hover:text-blue-800 dark:text-blue-400 dark:hover:text-blue-200"
    >
      {chapter.text}
    </a>
  );
}

function jumpToChapter(
  event: MouseEvent<HTMLAnchorElement>,
  id: string,
  index: number,
  targetId: string | undefined,
  matchOrder: boolean
) {
  const target = chapterElement(id, index, targetId, matchOrder);
  if (!target) return;
  event.preventDefault();
  if (matchOrder) {
    target.scrollIntoView({ behavior: "smooth", block: "nearest" });
  } else {
    scrollElementInAnchorRoot(target);
  }
  if (matchOrder) return;
  const next = `${window.location.pathname}${window.location.search}#${id}`;
  window.history.replaceState(null, "", next);
}

function chapterElement(
  id: string,
  index: number,
  targetId: string | undefined,
  matchOrder: boolean
): HTMLElement | null {
  const root = targetId ? document.getElementById(targetId) : document;
  if (!root) return null;
  if (matchOrder && root instanceof HTMLElement) {
    const headings = [...root.querySelectorAll<HTMLElement>("h2, h3")].filter(
      (heading) => (heading.textContent ?? "").replace(/\s+/g, " ").trim()
    );
    return headings[index] ?? null;
  }
  if (root === document) return document.getElementById(id);
  return root.querySelector<HTMLElement>(`[id="${id}"]`);
}
