"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { BrandMarkLink } from "@/components/shell/brand-mark";
import { AvatarMenu } from "./avatar-menu";
import { CommandPalette } from "./command-palette";
import { AgentToggleButton } from "@/components/agent/agent-toggle-button";
import { cn } from "@/lib/utils";

// Top-level destinations. Settings/audit live in the avatar dropdown.
// Submit is an action inside Workbench, not a destination here.
// Lookup is personal research at /research (freemium product stays at /lookup).
// Dashboards holds all three §10.1 audiences (24h analyst, 7d CTI lead,
// 30/90d executive); /home redirects there for back-compat.
const NAV = [
  { href: "/dashboards", label: "Dashboards" },
  { href: "/intelligence", label: "Intelligence" },
  { href: "/workbench", label: "Workbench" },
  { href: "/research", label: "Lookup" },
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
      <header className="sticky top-0 z-40 border-b border-foreground/10 bg-background">
        {/* Three-column grid: wordmark left, nav centered, actions right.
            Centering the nav keeps it visually anchored regardless of how
            many destinations there are or how wide the wordmark/actions side
            grows. */}
        <div className="grid h-[72px] w-full grid-cols-[1fr_auto_1fr] items-center gap-6 px-6 md:px-10">
          <BrandMarkLink href="/home" className="justify-self-start" />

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
                      ? "bg-primary text-primary-foreground"
                      : "text-foreground/70 hover:bg-foreground/[0.06] hover:text-foreground"
                  )}
                >
                  {n.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-3 justify-self-end">
            <AgentToggleButton />
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="inline-flex items-center gap-2 rounded-md border border-foreground/10 bg-card px-2.5 py-1.5 text-[14px] text-foreground/70 hover:border-foreground/15 hover:text-foreground transition-colors"
              aria-label="Search the workbench"
            >
              <span className="hidden lg:inline">Search</span>
              <kbd className="hidden lg:inline-flex items-center rounded border border-foreground/10 bg-foreground/[0.04] dark:bg-black/20 px-1.5 py-0.5 font-mono text-[12px] text-foreground/70">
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
