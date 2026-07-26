/**
 * Universal surface / rail / canvas backgrounds (decisions §38).
 * Complements BRAND_PANEL_* (marketing/account raised cards) with rail,
 * canvas, well, and dense workbench card roles.
 */

import { cn } from "@/lib/utils";

/** Full-bleed app canvas — transparent over ambient wash. */
export const SURFACE_CANVAS_CLASS = "bg-transparent text-foreground";

/**
 * Side rail (Lookup history). Flows into the canvas as one continuous surface —
 * no fill wash, just a hairline divider for structure. Not a raised card,
 * not liquid glass (glass is for the view switcher inside the rail).
 */
export const SURFACE_RAIL_CLASS = cn(
  "relative flex h-full min-h-0 shrink-0 flex-col overflow-hidden",
  "border-r border-foreground/[0.06]"
);

/** Sticky chrome strip over content (account nav host, etc.). */
export const SURFACE_STICKY_CHROME_CLASS =
  "sticky top-0 z-10 bg-background/80 backdrop-blur-sm";

/**
 * Notes / secondary input inside a panel. Flows white with a hairline edge —
 * no gray fill, so the field reads as part of one continuous surface.
 */
export const SURFACE_WELL_CLASS = cn(
  "rounded-lg border border-foreground/[0.1] bg-transparent",
  "outline-none transition-colors focus:border-foreground/25 focus:bg-foreground/[0.02]",
  "dark:border-white/[0.1]"
);

/** Section divider inside a rail or panel. */
export const SURFACE_DIVIDER_CLASS = "shrink-0 border-t border-foreground/[0.08]";

/**
 * Dense raised card — workbench, cases, intelligence, ops panels.
 * Prefer this over raw `bg-card` + ad-hoc borders. Use BRAND_PANEL_* for
 * Lookup/account marketing-adjacent cards (rounded-2xl + magenta shadow).
 */
export const SURFACE_CARD_CLASS = cn(
  "rounded-xl border border-foreground/[0.08]",
  "bg-gradient-to-b from-foreground/[0.03] to-transparent"
);

/** Quieter nested / secondary card (was often `bg-card/40`). */
export const SURFACE_CARD_MUTED_CLASS = cn(
  "rounded-xl border border-foreground/[0.06]",
  "bg-foreground/[0.02]"
);

/** Modal / dialog shell — opaque enough to sit over scrims. */
export const SURFACE_MODAL_CLASS = cn(
  "rounded-xl border border-foreground/[0.08] bg-card shadow-2xl"
);

export function surfaceCardClass(
  ...extra: Array<string | false | null | undefined>
): string {
  return cn(SURFACE_CARD_CLASS, ...extra);
}

export function surfaceCardMutedClass(
  ...extra: Array<string | false | null | undefined>
): string {
  return cn(SURFACE_CARD_MUTED_CLASS, ...extra);
}
