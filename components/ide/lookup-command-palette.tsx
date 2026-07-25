"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Bug, Clock, Crosshair, Home, Search, ShieldAlert, Settings } from "lucide-react";
import { useIdeLookup } from "@/components/ide/ide-lookup-context";
import { ideHistoryEntryLabel } from "@/lib/ide/history-entry";
import { LOOKUP_OPEN_PALETTE_EVENT } from "@/lib/ide/lookup-hotkeys";
import { classifyLookupQuery, pastedLookupValue } from "@/lib/ide/lookup-search-input";
import { cn } from "@/lib/utils";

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
  const inputRef = useRef<HTMLInputElement>(null);
  const pendingQueryRef = useRef("");

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && (event.key === "k" || event.key === "K")) {
        event.preventDefault();
        pendingQueryRef.current = "";
        setOpen((v) => !v);
      }
    }
    function onOpenEvent(event: Event) {
      pendingQueryRef.current = (event as CustomEvent<{ query?: string }>).detail?.query ?? "";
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
              if (event.key === "ArrowDown") {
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
            placeholder="Search indicators, history, actions…"
            aria-label="Command palette search"
            className="w-full bg-transparent py-3 text-[14px] text-foreground outline-none placeholder:text-foreground/40"
          />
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
