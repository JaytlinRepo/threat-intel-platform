"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Bug, Clock, Crosshair, Home, Search, ShieldAlert, Settings } from "lucide-react";
import { LookupBulkUploadButton } from "@/components/ide/lookup-bulk-upload-button";
import { useIdeLookup } from "@/components/ide/ide-lookup-context";
import { ideHistoryEntryLabel } from "@/lib/ide/history-entry";
import { LOOKUP_OPEN_PALETTE_EVENT } from "@/lib/ide/lookup-hotkeys";
import { classifyLookupQuery, pastedLookupValue } from "@/lib/ide/lookup-search-input";
import { cn } from "@/lib/utils";

/** A ready-to-run lookup pulled from the OS clipboard when the palette opens. */
interface ClipboardSuggestion {
  value: string;
  badge?: string;
  icon: PaletteItem["icon"];
}

/**
 * Peek the clipboard once on palette open (the open action is the user gesture,
 * so no permission prompt in a secure context) and offer it as a one-Enter
 * lookup. Deliberately conservative: only unambiguous, strictly-validated kinds
 * (indicators + CVEs) are offered — the malware/actor heuristics are fuzzy
 * enough that arbitrary copied prose would produce a bogus suggestion. Returns
 * null on any failure (denied, unfocused, empty, or not a clean IOC/CVE) so the
 * palette silently falls back to its normal behavior.
 */
async function readClipboardSuggestion(): Promise<ClipboardSuggestion | null> {
  if (typeof navigator === "undefined" || !navigator.clipboard?.readText) return null;
  let text: string;
  try {
    text = await navigator.clipboard.readText();
  } catch {
    return null;
  }
  const trimmed = text.trim();
  if (!trimmed || trimmed.length > 512) return null;
  // pastedLookupValue refangs a defanged token / extracts IOCs from a paragraph;
  // it returns null for a clean single token, so fall back to the raw text.
  const value = pastedLookupValue(text) ?? trimmed;
  if (!value || value.length > 512) return null;
  const kind = classifyLookupQuery(value);
  if (kind !== "indicator" && kind !== "cve") return null;
  const chrome = RUN_LOOKUP_KIND[kind]!;
  return { value, badge: chrome.badge, icon: chrome.icon };
}

interface PaletteItem {
  id: string;
  label: string;
  hint?: string;
  /** Optional type pill (e.g. "Threat actor") shown before the hint. */
  badge?: string;
  icon: "lookup" | "actor" | "malware" | "cve" | "history" | "home" | "settings";
  run: () => void;
}

const ICONS = {
  lookup: Search,
  actor: Crosshair,
  malware: Bug,
  cve: ShieldAlert,
  history: Clock,
  home: Home,
  settings: Settings,
} as const;

/** Type-aware chrome for the "run lookup" palette item — matches what Enter opens. */
const RUN_LOOKUP_KIND: Record<
  string,
  { icon: PaletteItem["icon"]; badge?: string }
> = {
  cve: { icon: "cve", badge: "CVE" },
  actor: { icon: "actor", badge: "Threat actor" },
  malware: { icon: "malware", badge: "Malware" },
  indicator: { icon: "lookup", badge: "Indicator" },
  mixed: { icon: "lookup", badge: "Multiple" },
  empty: { icon: "lookup" },
};

/**
 * ⌘K / Ctrl+K command palette for the Lookup workspace: run a lookup, jump to a
 * recent history item, or navigate — all keyboard-first. Mounted once by the
 * workspace; owns its own open/close via a global key listener.
 */
export function LookupCommandPalette() {
  const lookup = useIdeLookup();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [highlight, setHighlight] = useState(0);
  const [clipboardSuggestion, setClipboardSuggestion] = useState<ClipboardSuggestion | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const pendingQueryRef = useRef("");
  const openRef = useRef(false);

  useEffect(() => {
    openRef.current = open;
  }, [open]);

  useEffect(() => {
    // Kick the clipboard read from WITHIN the open gesture (keydown / dispatched
    // click), not the post-paint effect — browsers require the transient user
    // activation to still be live when readText() is called, and an effect one
    // task later can lose it. Fire-and-forget; null result just means no ghost.
    function beginClipboardRead(seeded: string) {
      if (seeded) {
        setClipboardSuggestion(null);
      } else {
        void readClipboardSuggestion().then(setClipboardSuggestion);
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && (event.key === "k" || event.key === "K")) {
        event.preventDefault();
        pendingQueryRef.current = "";
        const next = !openRef.current;
        openRef.current = next;
        if (next) beginClipboardRead("");
        else setClipboardSuggestion(null);
        setOpen(next);
      }
    }
    function onOpenEvent(event: Event) {
      const seeded = (event as CustomEvent<{ query?: string }>).detail?.query ?? "";
      pendingQueryRef.current = seeded;
      openRef.current = true;
      beginClipboardRead(seeded);
      setOpen(true);
    }
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener(LOOKUP_OPEN_PALETTE_EVENT, onOpenEvent);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener(LOOKUP_OPEN_PALETTE_EVENT, onOpenEvent);
    };
  }, []);

  useEffect(() => {
    if (open) {
      setQuery(pendingQueryRef.current);
      pendingQueryRef.current = "";
      setHighlight(0);
      // focus after the dialog paints
      requestAnimationFrame(() => inputRef.current?.focus());
    } else {
      // The clipboard read is started from the open gesture (see the listener
      // effect); here we only clear a stale suggestion when the palette closes.
      setClipboardSuggestion(null);
    }
  }, [open]);

  const items = useMemo<PaletteItem[]>(() => {
    if (!lookup) return [];
    const q = query.trim();
    const lower = q.toLowerCase();
    const out: PaletteItem[] = [];

    if (q.length > 0) {
      const kind = RUN_LOOKUP_KIND[classifyLookupQuery(q)] ?? RUN_LOOKUP_KIND.empty!;
      out.push({
        id: "run-lookup",
        label: `Look up “${q}”`,
        hint: "Enter",
        badge: kind.badge,
        icon: kind.icon,
        run: () => void lookup.runLookup(q),
      });
    }

    for (const entry of lookup.history) {
      const label = ideHistoryEntryLabel(entry);
      if (lower && !label.toLowerCase().includes(lower)) continue;
      out.push({
        id: `history-${entry.id}`,
        label,
        hint: entry.kind === "indicator" ? "Indicator" : entry.kind.toUpperCase(),
        icon: "history",
        run: () => void lookup.openHistoryEntry(entry),
      });
    }

    const nav: PaletteItem[] = [
      { id: "nav-home", label: "Go to Home", icon: "home", run: () => lookup.showHome() },
      {
        id: "nav-settings",
        label: "Account settings",
        icon: "settings",
        run: () => router.push("/lookup/account/settings"),
      },
    ];
    for (const item of nav) {
      if (lower && !item.label.toLowerCase().includes(lower)) continue;
      out.push(item);
    }
    return out.slice(0, 20);
  }, [lookup, query, router]);

  useEffect(() => {
    setHighlight((h) => Math.min(h, Math.max(0, items.length - 1)));
  }, [items.length]);

  if (!open || !lookup) return null;

  // Show the clipboard value as a dim, Tab-acceptable suggestion in the empty
  // input (rendered via the placeholder, so it aligns exactly with typed text
  // and vanishes the moment the user types).
  const showGhost = query.length === 0 && clipboardSuggestion !== null;

  function choose(index: number) {
    const item = items[index];
    if (!item) return;
    setOpen(false);
    item.run();
  }

  return (
    <div
      className="fixed inset-0 z-[200] flex items-start justify-center bg-black/40 px-4 pt-[12vh] backdrop-blur-[2px]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) setOpen(false);
      }}
    >
      <div
        role="dialog"
        aria-label="Command palette"
        className="w-full max-w-lg overflow-hidden rounded-2xl border border-foreground/10 bg-background shadow-2xl"
      >
        <div className="flex items-center gap-2 border-b border-foreground/10 px-3">
          <Search className="h-4 w-4 shrink-0 text-foreground/45" />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setHighlight(0);
            }}
            onPaste={(event) => {
              // Defang-paste: a report paragraph or defanged IOC becomes a clean
              // lookup query (see pastedLookupValue). Clean tokens paste normally.
              const next = pastedLookupValue(event.clipboardData.getData("text"));
              if (next == null) return;
              event.preventDefault();
              setQuery(next);
              setHighlight(0);
            }}
            onKeyDown={(event) => {
              if (event.key === "Tab" && showGhost) {
                // Accept the clipboard-derived suggestion into the query; the
                // user still presses Enter to run it (or edits first).
                event.preventDefault();
                setQuery(clipboardSuggestion!.value);
                setHighlight(0);
              } else if (event.key === "ArrowDown") {
                event.preventDefault();
                setHighlight((h) => Math.min(h + 1, items.length - 1));
              } else if (event.key === "ArrowUp") {
                event.preventDefault();
                setHighlight((h) => Math.max(h - 1, 0));
              } else if (event.key === "Enter") {
                event.preventDefault();
                choose(highlight);
              } else if (event.key === "Escape") {
                event.preventDefault();
                setOpen(false);
              }
            }}
            placeholder={
              showGhost
                ? clipboardSuggestion!.value
                : lookup.bulkAllowed
                  ? "Search, paste a list, or upload…"
                  : "Search indicators, history, actions…"
            }
            aria-label="Command palette search"
            className="w-full bg-transparent py-3 text-[14px] text-foreground outline-none placeholder:text-foreground/40"
          />
          {lookup.bulkAllowed ? (
            <LookupBulkUploadButton
              compact
              label="Upload list"
              disabled={lookup.busy || lookup.usageExhausted}
              onValues={(values) => {
                setOpen(false);
                void lookup.runBulkList(values);
              }}
              onError={(message) => {
                setOpen(false);
                lookup.reportError(message);
              }}
            />
          ) : null}
          {showGhost && (
            <span className="flex shrink-0 items-center gap-1.5 pl-2">
              {clipboardSuggestion!.badge && (
                <span className="rounded-full border border-foreground/15 px-1.5 py-0.5 text-[10px] uppercase tracking-widest text-foreground/55">
                  {clipboardSuggestion!.badge}
                </span>
              )}
              <span className="text-[10px] uppercase tracking-widest text-foreground/40">
                From clipboard
              </span>
              <kbd className="rounded-md border border-foreground/15 bg-foreground/[0.04] px-1.5 py-0.5 text-[11px] font-medium text-foreground/70">
                Tab
              </kbd>
            </span>
          )}
        </div>
        <ul className="max-h-[50vh] overflow-y-auto py-1">
          {items.length === 0 && (
            <li className="px-3 py-3 text-[13px] text-foreground/50">No matches.</li>
          )}
          {items.map((item, index) => {
            const Icon = ICONS[item.icon];
            return (
              <li key={item.id}>
                <button
                  type="button"
                  onMouseEnter={() => setHighlight(index)}
                  onMouseDown={(event) => {
                    event.preventDefault();
                    choose(index);
                  }}
                  className={cn(
                    "flex w-full items-center gap-3 px-3 py-2 text-left transition-colors",
                    index === highlight
                      ? "bg-foreground/[0.07] text-foreground"
                      : "text-foreground/80 hover:bg-foreground/[0.04]"
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0 text-foreground/45" />
                  <span className="min-w-0 flex-1 truncate text-[13px]">{item.label}</span>
                  {item.badge && (
                    <span className="shrink-0 rounded-full border border-foreground/15 px-1.5 py-0.5 text-[10px] uppercase tracking-widest text-foreground/55">
                      {item.badge}
                    </span>
                  )}
                  {item.hint && (
                    <span className="shrink-0 text-[10px] uppercase tracking-widest text-foreground/40">
                      {item.hint}
                    </span>
                  )}
                  {index === highlight && (
                    <ArrowRight className="h-3.5 w-3.5 shrink-0 text-foreground/40" />
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
