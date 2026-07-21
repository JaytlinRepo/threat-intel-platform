"use client";
import Link from "next/link";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { BrandMarkLink } from "@/components/shell/brand-mark";
import { AccountMenuItems } from "./avatar-menu";
import { AgentToggleButton } from "@/components/agent/agent-toggle-button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Menu, Search } from "lucide-react";
import { cn } from "@/lib/utils";

// Only pulled into the bundle once the palette is actually opened.
const CommandPalette = dynamic(
  () => import("./command-palette").then((mod) => mod.CommandPalette),
  { ssr: false }
);

// Top-level destinations. Settings/audit live in the account section of the menu.
// Submit is an action inside Workbench, not a destination here.
// Lookup is personal research at /research (freemium product stays at /lookup).
const NAV = [
  { href: "/dashboards", label: "Dashboards" },
  { href: "/intelligence", label: "Intelligence" },
  { href: "/workbench", label: "Workbench" },
  { href: "/ire", label: "IRE" },
  { href: "/research", label: "Lookup" },
];

export function TopNav() {
  const pathname = usePathname();

  const [paletteOpen, setPaletteOpen] = useState(false);
  // Once opened, keep the palette mounted (fast reopen) — but never mount it,
  // and never pull in its chunk, before the first open.
  const [paletteMounted, setPaletteMounted] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [isMac, setIsMac] = useState(true);

  const openPalette = () => {
    setPaletteMounted(true);
    setPaletteOpen(true);
  };

  // Hover-intent: open on hover, and keep it open while the pointer travels from
  // the button to the (portaled) menu. A short close delay avoids flicker.
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const openMenu = () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    setMenuOpen(true);
  };
  const scheduleClose = () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => setMenuOpen(false), 140);
  };

  useEffect(() => {
    if (typeof navigator !== "undefined") {
      setIsMac(/Mac|iPod|iPhone|iPad/.test(navigator.platform));
    }
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteMounted(true);
        setPaletteOpen((v) => !v);
      } else if (e.key === "/" && !isInputTarget(e.target)) {
        e.preventDefault();
        openPalette();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-foreground/[0.08] bg-background/70 backdrop-blur-md">
        <div className="grid h-[72px] w-full grid-cols-[1fr_minmax(0,42rem)_1fr] items-center gap-4 px-6 md:px-10">
          <div className="flex items-center gap-3 justify-self-start">
            <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  aria-label="Menu"
                  onMouseEnter={openMenu}
                  onMouseLeave={scheduleClose}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-md text-foreground/70 transition-colors hover:bg-foreground/[0.06] hover:text-foreground"
                >
                  <Menu className="h-5 w-5" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="start"
                onMouseEnter={openMenu}
                onMouseLeave={scheduleClose}
                onCloseAutoFocus={(e) => e.preventDefault()}
                className="w-64 max-h-[min(85vh,32rem)] overflow-y-auto"
              >
                <AccountMenuItems />

                <DropdownMenuSeparator />
                <DropdownMenuLabel className="px-3 py-1 text-[11px] uppercase tracking-widest text-foreground/60">
                  Navigate
                </DropdownMenuLabel>
                {NAV.map((n) => {
                  const active = pathname === n.href || pathname.startsWith(`${n.href}/`);
                  return (
                    <DropdownMenuItem key={n.href} asChild>
                      <Link
                        href={n.href}
                        className={cn(
                          "flex items-center text-[15px]",
                          active ? "font-semibold text-foreground" : "text-foreground/85"
                        )}
                      >
                        {n.label}
                      </Link>
                    </DropdownMenuItem>
                  );
                })}
              </DropdownMenuContent>
            </DropdownMenu>

            <BrandMarkLink href="/home" />
          </div>

          <div className="w-full">
            <button
              type="button"
              onClick={openPalette}
              aria-label="Search the workbench"
              className="flex w-full items-center gap-2.5 rounded-xl border border-foreground/[0.08] bg-gradient-to-b from-foreground/[0.03] to-transparent px-3.5 py-2 text-[14px] text-foreground/55 shadow-[0_10px_28px_-22px_hsl(var(--brand-magenta)/0.25)] transition-colors hover:border-foreground/20 hover:text-foreground/70"
            >
              <Search className="h-4 w-4 shrink-0 text-foreground/65" />
              <span className="flex-1 truncate text-left">
                Search indicators, actors, clusters…
              </span>
              <kbd className="hidden shrink-0 items-center rounded border border-foreground/10 bg-foreground/[0.04] px-1.5 py-0.5 font-mono text-[12px] text-foreground/60 dark:bg-black/20 sm:inline-flex">
                {isMac ? "⌘K" : "Ctrl K"}
              </kbd>
            </button>
          </div>

          <div className="flex items-center gap-3 justify-self-end">
            <AgentToggleButton />
          </div>
        </div>
      </header>

      {paletteMounted && (
        <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
      )}
    </>
  );
}

function isInputTarget(t: EventTarget | null): boolean {
  if (!t || !(t instanceof HTMLElement)) return false;
  const tag = t.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || t.isContentEditable;
}
