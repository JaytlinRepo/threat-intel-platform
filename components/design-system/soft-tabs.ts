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

/** Lookup detail / dossier section tabs (slightly larger + brand wash when active). */
export const SOFT_TAB_ITEM_DETAIL_CLASS =
  "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[14px] transition-colors duration-150";

export const SOFT_TAB_ITEM_DETAIL_ACTIVE_CLASS = cn(
  "bg-gradient-to-b from-[hsl(var(--brand-magenta)/0.12)] to-[hsl(var(--brand-cyan)/0.06)]",
  "text-foreground ring-1 ring-inset ring-foreground/[0.06]"
);

export const SOFT_TAB_ITEM_DETAIL_IDLE_CLASS =
  "text-foreground/60 hover:text-foreground";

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
