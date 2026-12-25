export const ANCHOR_SCROLL_ROOT = "[data-anchor-scroll-root]";
/** Clears the sticky landing nav when the window is the scroller. */
export const ANCHOR_SCROLL_OFFSET_PX = 80;

export function computeAnchorScrollTop(input: {
  targetTop: number;
  rootTop: number;
  rootScrollTop: number;
  offset?: number;
}): number {
  const offset = input.offset ?? ANCHOR_SCROLL_OFFSET_PX;
  return Math.max(
    0,
    input.targetTop - input.rootTop + input.rootScrollTop - offset
  );
}

function canScroll(element: HTMLElement): boolean {
  return element.scrollHeight > element.clientHeight + 1;
}

export function scrollElementInRoot(
  target: HTMLElement,
  root: HTMLElement,
  behavior: ScrollBehavior = "smooth",
  offset: number = ANCHOR_SCROLL_OFFSET_PX
): void {
  const targetBox = target.getBoundingClientRect();
  const rootBox = root.getBoundingClientRect();
  root.scrollTo({
    top: computeAnchorScrollTop({
      targetTop: targetBox.top,
      rootTop: rootBox.top,
      rootScrollTop: root.scrollTop,
      offset,
    }),
    behavior,
  });
}

export function scrollElementInAnchorRoot(
  target: HTMLElement,
  behavior: ScrollBehavior = "smooth"
): void {
  const marked = document.querySelector<HTMLElement>(ANCHOR_SCROLL_ROOT);
  const root = marked && canScroll(marked) ? marked : null;
  if (!root) {
    const top = computeAnchorScrollTop({
      targetTop: target.getBoundingClientRect().top,
      rootTop: 0,
      rootScrollTop: window.scrollY,
    });
    window.scrollTo({ top, behavior });
    return;
  }
  scrollElementInRoot(target, root, behavior);
}

export function elementForHash(
  hash: string,
  root: ParentNode | null = null
): HTMLElement | null {
  const id = decodeURIComponent(hash.replace(/^#/, ""));
  if (!id) return null;
  const scope = root ?? document;
  try {
    const match = scope.querySelector<HTMLElement>(`#${CSS.escape(id)}`);
    if (match) return match;
  } catch {
    // Invalid selector — fall through to getElementById.
  }
  return document.getElementById(id);
}
