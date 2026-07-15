"use client";

import type { ReactNode } from "react";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "@/components/shell/theme-provider";
import { cn } from "@/lib/utils";
import type { Theme } from "@/lib/theme";

export function ThemeToggle({
  className,
  compact = false,
}: {
  className?: string;
  /** Icon-only control for dense headers. */
  compact?: boolean;
}) {
  const { theme, setTheme } = useTheme();

  if (compact) {
    const next: Theme = theme === "light" ? "dark" : "light";
    return (
      <button
        type="button"
        onClick={() => setTheme(next)}
        className={cn(
          "inline-flex h-8 w-8 items-center justify-center rounded-md text-foreground/70 transition-colors hover:bg-foreground/[0.06] hover:text-foreground",
          className
        )}
        aria-label="Toggle color theme"
        title={next === "light" ? "Switch to light mode" : "Switch to dark mode"}
      >
        {/* Keep both SVGs in the tree so SSR (html.dark) and a boot-script
            switch to light don't replace <path> nodes during hydrate. */}
        <span className="relative inline-flex h-4 w-4" aria-hidden>
          <Moon className="absolute inset-0 h-4 w-4 opacity-100 dark:opacity-0" />
          <Sun className="absolute inset-0 h-4 w-4 opacity-0 dark:opacity-100" />
        </span>
      </button>
    );
  }

  return (
    <div
      className={cn(
        "inline-flex rounded-md border border-border bg-background/40 p-0.5",
        className
      )}
      role="group"
      aria-label="Appearance"
    >
      <ThemeSegment
        active={theme === "light"}
        onClick={() => setTheme("light")}
        label="Light"
        icon={<Sun className="h-3.5 w-3.5" />}
      />
      <ThemeSegment
        active={theme === "dark"}
        onClick={() => setTheme("dark")}
        label="Dark"
        icon={<Moon className="h-3.5 w-3.5" />}
      />
    </div>
  );
}

function ThemeSegment({
  active,
  onClick,
  label,
  icon,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  icon: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-[13px] transition-colors",
        active
          ? "bg-foreground/[0.08] font-medium text-foreground"
          : "text-foreground/65 hover:text-foreground"
      )}
    >
      {icon}
      {label}
    </button>
  );
}
