"use client";

import { useEffect } from "react";

/**
 * Global keyboard shortcuts for the Lookup workspace. Kept deliberately small
 * and robust: focus-search is done via DOM query; tab-switch and copy are
 * dispatched as CustomEvents that LookupDetail listens for (no fragile
 * DOM-clicking of specific buttons).
 *
 *   /        open the pop-out search palette
 *   1-4      switch detail tab (Overview / Intelligence / ATT&CK / Reports)
 *   c        copy the current indicator value
 *
 * Shortcuts never fire while typing in an input/textarea/contenteditable, and
 * never when a modifier (⌘/Ctrl/Alt) is held so browser shortcuts are intact.
 */

export const LOOKUP_TAB_EVENT = "vx-lookup-tab";
export const LOOKUP_COPY_INDICATOR_EVENT = "vx-lookup-copy-indicator";
/** Ask the command palette (the pop-out search) to open. */
export const LOOKUP_OPEN_PALETTE_EVENT = "vx-lookup-open-palette";

/** Open the pop-out search palette from anywhere (top-nav click, `/` shortcut). */
export function openLookupPalette(initialQuery?: string): void {
  window.dispatchEvent(
    new CustomEvent(LOOKUP_OPEN_PALETTE_EVENT, { detail: { query: initialQuery ?? "" } })
  );
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    target.isContentEditable
  );
}

export function useLookupHotkeys(): void {
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (isEditableTarget(event.target)) return;

      if (event.key === "/") {
        event.preventDefault();
        openLookupPalette();
        return;
      }

      if (event.key >= "1" && event.key <= "4") {
        event.preventDefault();
        window.dispatchEvent(
          new CustomEvent(LOOKUP_TAB_EVENT, { detail: { index: Number(event.key) - 1 } })
        );
        return;
      }

      if (event.key === "c" || event.key === "C") {
        event.preventDefault();
        window.dispatchEvent(new CustomEvent(LOOKUP_COPY_INDICATOR_EVENT));
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}
