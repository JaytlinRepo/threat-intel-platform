"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { AvatarMenu } from "./avatar-menu";
import { CommandPalette } from "./command-palette";
import { AgentToggleButton } from "@/components/agent/agent-toggle-button";
import { BRAND_WORDMARK } from "@/lib/brand";

// Three top-level destinations only. Settings/audit live in the avatar dropdown.
// Submit is an action inside Workbench, not a destination here.
// Dashboards holds all three §10.1 audiences (24h analyst, 7d CTI lead,
// 30/90d executive); /home redirects there for back-compat.
const NAV = [
  { href: "/dashboards", label: "Dashboards" },
  { href: "/intelligence", label: "Intelligence" },
  { href: "/workbench", label: "Workbench" },
];

export function TopNav() {
  const pathname = usePathname();

  const [paletteOpen, setPaletteOpen] = useState(false);
  const [isMac, setIsMac] = useState(true);

  useEffect(() => {
    if (typeof navigator !== "undefined") {
      setIsMac(/Mac|iPod|iPhone|iPad/.test(navigator.platform));
    }
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      } else if (e.key === "/" && !isInputTarget(e.target)) {
        e.preventDefault();
        setPaletteOpen(true);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#0F1523]/85 backdrop-blur">
        {/* Three-column grid: wordmark left, nav centered, actions right.
            Centering the nav keeps it visually anchored regardless of how
            many destinations there are or how wide the wordmark/actions side
            grows. */}
        <div className="grid h-[72px] w-full grid-cols-[1fr_auto_1fr] items-center gap-6 px-6 md:px-10">
          {/* Workspace identity (left cell) */}
          <Link href="/home" className="flex items-center gap-2.5 shrink-0 justify-self-start">
            <span className="relative inline-flex h-7 w-7 items-center justify-center">
              <span className="absolute inset-0 rounded-full border-[3px] border-[#D6D8D8]" />
              <span className="absolute left-1/2 top-1/2 h-[3px] w-2.5 -translate-x-1/2 -translate-y-1/2 bg-card" />
            </span>
            <span className="text-[15px] font-semibold tracking-[0.04em] text-[#D6D8D8]">
              {BRAND_WORDMARK}
            </span>
          </Link>

          {/* Three destinations (center cell) */}
          <nav className="hidden md:flex items-center gap-1 justify-self-center">
            {NAV.map((n) => {
              const active = pathname === n.href || pathname.startsWith(`${n.href}/`);
              return (
                <Link
                  key={n.href}
                  href={n.href}
                  className={cn(
                    "rounded-md px-3 py-1.5 text-[14px] transition-colors",
                    active
                      ? "bg-[#D6D8D8] text-[#0F1523]"
                      : "text-[#D6D8D8]/70 hover:bg-white/[0.06] hover:text-[#D6D8D8]"
                  )}
                >
                  {n.label}
                </Link>
              );
            })}
          </nav>

          {/* Actions (right cell) */}
          <div className="flex items-center gap-3 justify-self-end">
            <AgentToggleButton />
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="inline-flex items-center gap-2 rounded-md border border-white/10 bg-card px-2.5 py-1.5 text-[14px] text-[#D6D8D8]/70 hover:border-white/15 hover:text-[#D6D8D8] transition-colors"
              aria-label="Search the workbench"
            >
              <span className="hidden lg:inline">Search</span>
              <kbd className="hidden lg:inline-flex items-center rounded border border-white/10 bg-white/[0.04] px-1.5 py-0.5 font-mono text-[12px] text-[#D6D8D8]/70">
                {isMac ? "⌘K" : "Ctrl K"}
              </kbd>
            </button>

            <AvatarMenu />
          </div>
        </div>
      </header>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </>
  );
}

function isInputTarget(t: EventTarget | null): boolean {
  if (!t || !(t instanceof HTMLElement)) return false;
  const tag = t.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || t.isContentEditable;
}
