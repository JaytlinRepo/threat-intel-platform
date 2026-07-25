/**
 * Universal search / filter field chrome (decisions §38).
 * Soft rounded shell + icon + optional shortcut kbd — not liquid glass.
 */

import { cn } from "@/lib/utils";

/**
 * Primary search shell — matches the soft rounded reference:
 * light fill, hairline border, ~12–16px radius, icon left, kbd right.
 */
export const SEARCH_FIELD_SHELL_CLASS = cn(
  "flex w-full items-center gap-2.5 rounded-xl border border-foreground/12",
  "bg-foreground/[0.04] px-3.5 py-2.5",
  "transition-[border-color,background-color] duration-150",
  "hover:border-foreground/20 hover:bg-foreground/[0.06]",
  "focus-within:border-foreground/25 focus-within:bg-foreground/[0.055]",
  "dark:bg-white/[0.05]"
);

/** Dense rail / list filter — same vocabulary, tighter. */
export const SEARCH_FIELD_SHELL_COMPACT_CLASS = cn(
  "flex w-full items-center gap-2 rounded-xl border border-foreground/12",
  "bg-foreground/[0.04] px-2.5 py-1.5",
  "transition-[border-color,background-color] duration-150",
  "hover:border-foreground/20 hover:bg-foreground/[0.06]",
  "focus-within:border-foreground/25 focus-within:bg-foreground/[0.055]",
  "dark:bg-white/[0.05]"
);

export const SEARCH_FIELD_INPUT_CLASS = cn(
  "min-w-0 flex-1 bg-transparent text-[14px] text-foreground outline-none",
  "placeholder:text-foreground/45"
);

export const SEARCH_FIELD_INPUT_COMPACT_CLASS = cn(
  "min-w-0 flex-1 bg-transparent text-[12.5px] text-foreground outline-none",
  "placeholder:text-foreground/45"
);

export const SEARCH_FIELD_ICON_CLASS = "h-4 w-4 shrink-0 text-foreground/45";

export const SEARCH_FIELD_ICON_COMPACT_CLASS = "h-3.5 w-3.5 shrink-0 text-foreground/45";

export const SEARCH_FIELD_KBD_CLASS = cn(
  "hidden shrink-0 items-center rounded-md border border-foreground/12",
  "bg-background/70 px-1.5 py-0.5 font-mono text-[11px] leading-none text-foreground/45",
  "sm:inline-flex"
);

export const SEARCH_FIELD_CLEAR_CLASS =
  "shrink-0 rounded-md p-0.5 text-foreground/40 hover:text-foreground";

/** @deprecated Use SEARCH_FIELD_SHELL_CLASS + SEARCH_FIELD_INPUT_CLASS. */
export const SEARCH_FIELD_CLASS = cn(
  SEARCH_FIELD_SHELL_CLASS,
  "pl-10 pr-9 outline-none placeholder:text-foreground/45"
);

/** @deprecated Use SEARCH_FIELD_SHELL_COMPACT_CLASS + SEARCH_FIELD_INPUT_COMPACT_CLASS. */
export const SEARCH_FIELD_COMPACT_CLASS = cn(
  "w-full rounded-xl border border-foreground/12 bg-foreground/[0.04] py-1.5 pl-7 pr-7 text-[12.5px] text-foreground outline-none",
  "placeholder:text-foreground/45",
  "transition-colors",
  "hover:border-foreground/20 hover:bg-foreground/[0.06]",
  "focus:border-foreground/25 focus:bg-foreground/[0.055]",
  "dark:bg-white/[0.05]"
);

/** @deprecated Alias of SEARCH_FIELD_SHELL_CLASS. */
export const SEARCH_FIELD_PILL_SHELL_CLASS = SEARCH_FIELD_SHELL_CLASS;

export function searchFieldShellClass(
  size: "default" | "compact" = "default",
  ...extra: Array<string | false | null | undefined>
): string {
  return cn(
    size === "compact" ? SEARCH_FIELD_SHELL_COMPACT_CLASS : SEARCH_FIELD_SHELL_CLASS,
    ...extra
  );
}

/** @deprecated Prefer searchFieldShellClass. */
export function searchFieldClass(
  size: "default" | "compact" = "default",
  ...extra: Array<string | false | null | undefined>
): string {
  return cn(
    size === "compact" ? SEARCH_FIELD_COMPACT_CLASS : SEARCH_FIELD_CLASS,
    ...extra
  );
}
