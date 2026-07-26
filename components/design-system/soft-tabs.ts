/**
 * Soft nav / section tabs — not liquid glass (decisions §38).
 * Glass is for SegmentedControl toggles only.
 */

import { cn } from "@/lib/utils";

/** Horizontal scroll row for section / guide tabs. */
export const SOFT_TAB_STRIP_CLASS =
  "flex items-center gap-1 overflow-x-auto";

/** Sticky chrome strip (account sections). */
export const SOFT_TAB_STICKY_STRIP_CLASS = cn(
  "sticky top-0 z-10 flex gap-1 overflow-x-auto border-b border-foreground/[0.08]",
  "bg-background/95 py-2 backdrop-blur-sm"
);

export const SOFT_TAB_ITEM_CLASS =
  "inline-flex shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 text-[13px] transition-colors";

export const SOFT_TAB_ITEM_ACTIVE_CLASS =
  "bg-foreground/[0.08] font-medium text-foreground";

export const SOFT_TAB_ITEM_IDLE_CLASS =
  "text-foreground/70 hover:bg-foreground/[0.06] hover:text-foreground";

/**
 * Detail-panel section tabs (Lookup dossier, indicator detail, etc.) — an
 * underline strip: minimal border-bottom active indicator, no fill or gradient.
 * Pair with SOFT_TAB_DETAIL_STRIP_CLASS on the container for the baseline rule.
 */
export const SOFT_TAB_DETAIL_STRIP_CLASS =
  "flex items-center gap-1 overflow-x-auto border-b border-foreground/[0.08]";

export const SOFT_TAB_ITEM_DETAIL_CLASS =
  "group inline-flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2.5 text-[14px] transition-colors";

export const SOFT_TAB_ITEM_DETAIL_ACTIVE_CLASS = "border-foreground text-foreground";

export const SOFT_TAB_ITEM_DETAIL_IDLE_CLASS =
  "border-transparent text-foreground/60 hover:text-foreground";

export function softTabItemClass(
  active: boolean,
  ...extra: Array<string | false | null | undefined>
): string {
  return cn(
    SOFT_TAB_ITEM_CLASS,
    active ? SOFT_TAB_ITEM_ACTIVE_CLASS : SOFT_TAB_ITEM_IDLE_CLASS,
    ...extra
  );
}

export function softTabItemDetailClass(
  active: boolean,
  ...extra: Array<string | false | null | undefined>
): string {
  return cn(
    SOFT_TAB_ITEM_DETAIL_CLASS,
    active ? SOFT_TAB_ITEM_DETAIL_ACTIVE_CLASS : SOFT_TAB_ITEM_DETAIL_IDLE_CLASS,
    ...extra
  );
}
