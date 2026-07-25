/**
 * Underline session / document tab strip — open Lookup sessions, multi-doc chrome.
 * Section / guide tabs use soft-tabs. Liquid glass is for SegmentedControl only.
 */

import { cn } from "@/lib/utils";

export const SESSION_TAB_STRIP_CLASS =
  "flex shrink-0 items-center gap-1 overflow-x-auto border-b border-foreground/[0.08] px-4 md:px-6";

export const SESSION_TAB_ITEM_CLASS =
  "group flex shrink-0 items-center gap-1.5 border-b-2 py-2 pl-2 pr-1 text-[13px] transition-colors";

export const SESSION_TAB_ITEM_ACTIVE_CLASS = "border-foreground text-foreground";

export const SESSION_TAB_ITEM_IDLE_CLASS =
  "border-transparent text-foreground/55 hover:text-foreground";

export function sessionTabItemClass(active: boolean, className?: string): string {
  return cn(
    SESSION_TAB_ITEM_CLASS,
    active ? SESSION_TAB_ITEM_ACTIVE_CLASS : SESSION_TAB_ITEM_IDLE_CLASS,
    className
  );
}
