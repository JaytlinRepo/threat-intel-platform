"use client";

import { useEffect } from "react";
import {
  ANCHOR_SCROLL_ROOT,
  elementForHash,
  scrollElementInAnchorRoot,
} from "@/components/shell/anchor-scroll";

/** Hash links inside the rounded article scroller, not the window. */
export function AnchorScrollListener() {
  useEffect(() => {
    const root = document.querySelector<HTMLElement>(ANCHOR_SCROLL_ROOT);
    if (!root) return;

    function go(hash: string, behavior: ScrollBehavior) {
      const target = elementForHash(hash, root);
      if (target) scrollElementInAnchorRoot(target, behavior);
    }

    function onClick(event: MouseEvent) {
      const anchor = (event.target as HTMLElement | null)?.closest("a");
      if (!anchor) return;
      const href = anchor.getAttribute("href");
      if (!href?.startsWith("#") || href === "#") return;
      const target = elementForHash(href, root);
      if (!target) return;
      event.preventDefault();
      window.history.replaceState(
        null,
        "",
        `${window.location.pathname}${window.location.search}${href}`
      );
      go(href, "smooth");
    }

    root.addEventListener("click", onClick);
    if (window.location.hash) {
      requestAnimationFrame(() => go(window.location.hash, "auto"));
    }
    return () => root.removeEventListener("click", onClick);
  }, []);

  return null;
}
