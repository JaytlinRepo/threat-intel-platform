"use client";

import { useEffect } from "react";

/** One shortcut row: the key(s) and what they do. */
const SHORTCUTS: { keys: string[]; label: string }[] = [
  { keys: ["/"], label: "Open the search palette" },
  { keys: ["j"], label: "Next indicator in history" },
  { keys: ["k"], label: "Previous indicator in history" },
  { keys: ["1", "4"], label: "Switch detail tab (Overview to Reports)" },
  { keys: ["c"], label: "Copy the indicator value" },
  { keys: ["e"], label: "Copy the assessment as Markdown" },
  { keys: ["n"], label: "Jump to your notes" },
  { keys: ["?"], label: "Toggle this cheatsheet" },
];

function Key({ children }: { children: string }) {
  return (
    <kbd className="inline-flex min-w-[1.6rem] items-center justify-center rounded-md border border-foreground/15 bg-foreground/[0.04] px-1.5 py-0.5 text-[12px] font-medium text-foreground/80">
      {children}
    </kbd>
  );
}

/** Dismissible keyboard-shortcut cheatsheet, toggled by `?` (see useLookupHotkeys). */
export function LookupShortcutsOverlay({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[200] flex items-start justify-center bg-black/40 px-4 pt-[16vh] backdrop-blur-[2px]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-label="Keyboard shortcuts"
        className="w-full max-w-md overflow-hidden rounded-2xl border border-foreground/10 bg-background shadow-2xl"
      >
        <div className="border-b border-foreground/10 px-4 py-3">
          <h2 className="text-[13px] uppercase tracking-[0.14em] text-foreground/55">
            Keyboard shortcuts
          </h2>
        </div>
        <ul className="divide-y divide-foreground/[0.06]">
          {SHORTCUTS.map((shortcut) => (
            <li
              key={shortcut.label}
              className="flex items-center justify-between gap-4 px-4 py-2.5"
            >
              <span className="text-[14px] text-foreground/80">{shortcut.label}</span>
              <span className="flex shrink-0 items-center gap-1">
                {shortcut.keys.length === 2 ? (
                  <>
                    <Key>{shortcut.keys[0]}</Key>
                    <span className="text-[12px] text-foreground/40">to</span>
                    <Key>{shortcut.keys[1]}</Key>
                  </>
                ) : (
                  shortcut.keys.map((key) => <Key key={key}>{key}</Key>)
                )}
              </span>
            </li>
          ))}
        </ul>
        <div className="border-t border-foreground/10 px-4 py-2.5 text-[12px] text-foreground/50">
          Press Escape or ? to close.
        </div>
      </div>
    </div>
  );
}
