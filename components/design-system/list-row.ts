/**
 * Universal dense list row chrome (history, feeds, collections).
 * Active = soft fill + inset hairline ring — never pastel kind pills.
 */

import { cn } from "@/lib/utils";

export const LIST_STACK_CLASS = "min-h-0 flex-1 space-y-0.5 overflow-y-auto pr-0.5";

export const LIST_ROW_CLASS = cn(
  "min-w-0 flex-1 rounded-lg px-2.5 py-2 text-left transition-colors",
  "hover:bg-foreground/[0.06] text-foreground/85"
);

export const LIST_ROW_ACTIVE_CLASS =
  "bg-foreground/[0.09] text-foreground ring-1 ring-inset ring-foreground/[0.1] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]";

export const LIST_ROW_IDLE_CLASS = "text-foreground/85";

export const LIST_ROW_REMOVE_CLASS = cn(
  "mt-1 shrink-0 self-start rounded-md p-1 text-foreground/35 opacity-0 transition-opacity",
  "hover:bg-foreground/[0.06] hover:text-red-700 dark:hover:text-red-300/90",
  "group-hover:opacity-100 focus-visible:opacity-100"
);

export const LIST_EMPTY_CLASS =
  "rounded-md border border-dashed border-foreground/[0.1] px-2.5 py-3 text-[12px] leading-snug text-foreground/55";

export function listRowClass(
  active: boolean,
  ...extra: Array<string | false | null | undefined>
): string {
  return cn(
    LIST_ROW_CLASS,
    active ? LIST_ROW_ACTIVE_CLASS : LIST_ROW_IDLE_CLASS,
    ...extra
  );
}
