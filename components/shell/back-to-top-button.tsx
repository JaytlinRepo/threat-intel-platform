"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { ArrowUp } from "lucide-react";

const TOC_SELECTOR = 'nav[aria-label="On this page"]';
const SCROLL_ROOT = "[data-anchor-scroll-root]";
const TOP_THRESHOLD_PX = 32;

export function shouldShowBackToTop(input: {
  scrollTop: number;
  hasHash: boolean;
  isPastToc: boolean;
  hasToc: boolean;
}): boolean {
  if (!input.hasToc) return false;
  if (input.scrollTop < TOP_THRESHOLD_PX) return false;
  return input.hasHash || input.isPastToc;
}

function scrollTopOf(root: HTMLElement | null): number {
  const inner = root?.scrollTop ?? 0;
  return Math.max(window.scrollY, inner);
}

export function BackToTopButton() {
  const pathname = usePathname();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const root = document.querySelector<HTMLElement>(SCROLL_ROOT);

    function update() {
      const scope = root ?? document;
      const navs = [...scope.querySelectorAll(TOC_SELECTOR)];
      setVisible(
        shouldShowBackToTop({
          scrollTop: scrollTopOf(root),
          hasHash: Boolean(window.location.hash.replace(/^#/, "")),
          isPastToc: navs.some((nav) => nav.getBoundingClientRect().bottom < 16),
          hasToc: navs.length > 0,
        })
      );
    }

    function updateAfterJump() {
      requestAnimationFrame(update);
    }

    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("hashchange", update);
    root?.addEventListener("scroll", update, { passive: true });
    root?.addEventListener("click", updateAfterJump);
    document.addEventListener("click", updateAfterJump);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("hashchange", update);
      root?.removeEventListener("scroll", update);
      root?.removeEventListener("click", updateAfterJump);
      document.removeEventListener("click", updateAfterJump);
    };
  }, [pathname]);

  if (!visible) return null;

  return (
    <button
      type="button"
      aria-label="Back to top"
      onClick={() => {
        const root = document.querySelector<HTMLElement>(SCROLL_ROOT);
        window.scrollTo({ top: 0, behavior: "smooth" });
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
      className="fixed bottom-6 right-6 z-50 inline-flex items-center gap-2 rounded-full border border-foreground/20 bg-background/90 px-4 py-2 text-[13px] text-foreground/80 shadow-[0_8px_24px_-16px_hsl(var(--foreground)/0.45)] backdrop-blur-sm transition-colors hover:border-foreground/40 hover:text-foreground"
    >
      <ArrowUp className="h-3.5 w-3.5" aria-hidden />
      Back to top
    </button>
  );
}
