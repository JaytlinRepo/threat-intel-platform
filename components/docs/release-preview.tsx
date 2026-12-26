"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { ArrowUp, X } from "lucide-react";
import { ReleaseNote } from "@/components/docs/release-note";
import { ShareBar } from "@/components/share/share-bar";
import { shouldShowBackToTop } from "@/components/shell/back-to-top-button";
import { ANCHOR_SCROLL_ROOT, scrollElementInRoot } from "@/components/shell/anchor-scroll";
import { listReleaseChapters } from "@/lib/docs/release-chapters";
import {
  DOCS_RELEASES_PATH,
  docsReleasePath,
  type DocsRelease,
} from "@/lib/docs/releases";

const PREVIEW_SCROLL_OFFSET_PX = 16;

export function ReleasePreview({ release }: { release: DocsRelease }) {
  const router = useRouter();
  const path = docsReleasePath(release);
  const chapters = listReleaseChapters(release);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [mounted, setMounted] = useState(false);

  const close = useCallback(() => {
    router.push(DOCS_RELEASES_PATH, { scroll: false });
  }, [router]);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") close();
    }
    const pageRoot = document.querySelector<HTMLElement>(ANCHOR_SCROLL_ROOT);
    const previousBodyOverflow = document.body.style.overflow;
    const previousRootOverflow = pageRoot?.style.overflow ?? "";
    document.body.style.overflow = "hidden";
    if (pageRoot) pageRoot.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previousBodyOverflow;
      if (pageRoot) pageRoot.style.overflow = previousRootOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [close]);

  useEffect(() => {
    const pane = scrollRef.current;
    if (!pane || !mounted) return;
    const scrollRoot: HTMLElement = pane;

    function jump(hash: string, behavior: ScrollBehavior) {
      const target = elementInRoot(scrollRoot, hash);
      if (target) {
        scrollElementInRoot(target, scrollRoot, behavior, PREVIEW_SCROLL_OFFSET_PX);
      }
    }

    function onClick(event: MouseEvent) {
      const anchor = (event.target as HTMLElement | null)?.closest("a");
      const href = anchor?.getAttribute("href");
      if (!href?.startsWith("#") || href === "#") return;
      const target = elementInRoot(scrollRoot, href);
      if (!target) return;
      event.preventDefault();
      window.history.replaceState(
        null,
        "",
        `${window.location.pathname}${window.location.search}${href}`
      );
      jump(href, "smooth");
    }

    scrollRoot.addEventListener("click", onClick);
    const hash = window.location.hash;
    if (hash) requestAnimationFrame(() => jump(hash, "auto"));
    else scrollRoot.scrollTo({ top: 0 });
    return () => scrollRoot.removeEventListener("click", onClick);
  }, [release.id, mounted]);

  if (!mounted) return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="release-preview-title"
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm sm:p-8 lg:p-12"
      onClick={close}
    >
      <div
        className="relative flex h-[min(90dvh,calc(100dvh-5rem))] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-foreground/15 bg-background shadow-[0_24px_64px_-28px_hsl(var(--foreground)/0.45)]"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-foreground/10 px-5 py-3 sm:px-8">
          <p className="text-[12px] uppercase tracking-[0.18em] text-foreground/55">
            Release
          </p>
          <button
            type="button"
            onClick={close}
            aria-label="Close preview"
            className="rounded-full p-1.5 text-foreground/55 transition-colors hover:bg-foreground/10 hover:text-foreground"
          >
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>
        <div className="relative min-h-0 flex-1 overflow-hidden">
          <div
            ref={scrollRef}
            data-release-preview-scroll
            className="absolute inset-0 overflow-y-auto overscroll-contain px-5 py-6 sm:px-8 sm:py-8"
          >
            <div className="space-y-4 pb-16">
              <h2 id="release-preview-title" className="sr-only">
                {release.title}
              </h2>
              <ReleaseNote release={release} chapters={chapters} />
            </div>
          </div>
          <ReleasePreviewBackToTop scrollRef={scrollRef} />
        </div>
        <div className="shrink-0 border-t border-foreground/10 px-5 py-3 sm:px-8">
          <ShareBar path={path} title={release.title} text={release.summary} />
        </div>
      </div>
    </div>,
    document.body
  );
}

function ReleasePreviewBackToTop({
  scrollRef,
}: {
  scrollRef: RefObject<HTMLDivElement | null>;
}) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const pane = scrollRef.current;
    if (!pane) return;
    const scrollRoot: HTMLElement = pane;

    function update() {
      const nav = scrollRoot.querySelector('nav[aria-label="On this page"]');
      setVisible(
        shouldShowBackToTop({
          scrollTop: scrollRoot.scrollTop,
          hasHash: Boolean(window.location.hash.replace(/^#/, "")),
          isPastToc: nav
            ? nav.getBoundingClientRect().bottom <
              scrollRoot.getBoundingClientRect().top + 16
            : false,
          hasToc: Boolean(nav),
        })
      );
    }

    function updateAfterJump() {
      requestAnimationFrame(update);
    }

    update();
    scrollRoot.addEventListener("scroll", update, { passive: true });
    scrollRoot.addEventListener("click", updateAfterJump);
    window.addEventListener("hashchange", update);
    return () => {
      scrollRoot.removeEventListener("scroll", update);
      scrollRoot.removeEventListener("click", updateAfterJump);
      window.removeEventListener("hashchange", update);
    };
  }, [scrollRef]);

  if (!visible) return null;

  return (
    <button
      type="button"
      aria-label="Back to top"
      onClick={() => {
        const root = scrollRef.current;
        root?.scrollTo({ top: 0, behavior: "smooth" });
        if (window.location.hash) {
          window.history.replaceState(
            null,
            "",
            `${window.location.pathname}${window.location.search}`
          );
        }
        setVisible(false);
      }}
      className="absolute bottom-4 right-4 z-10 inline-flex items-center gap-2 rounded-full border border-foreground/20 bg-background/90 px-4 py-2 text-[13px] text-foreground/80 shadow-[0_8px_24px_-16px_hsl(var(--foreground)/0.45)] backdrop-blur-sm transition-colors hover:border-foreground/40 hover:text-foreground"
    >
      <ArrowUp className="h-3.5 w-3.5" aria-hidden />
      Back to top
    </button>
  );
}

function elementInRoot(root: HTMLElement, hash: string): HTMLElement | null {
  const id = decodeURIComponent(hash.replace(/^#/, ""));
  if (!id) return null;
  try {
    return root.querySelector<HTMLElement>(`#${CSS.escape(id)}`);
  } catch {
    return null;
  }
}
