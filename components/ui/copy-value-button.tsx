"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { cn } from "@/lib/utils";

export function CopyValueButton({
  value,
  className,
  label = "Copy",
  size = "default",
  variant = "default",
}: {
  value: string;
  className?: string;
  label?: string;
  size?: "default" | "sm";
  variant?: "default" | "ghost";
}) {
  const [copied, setCopied] = useState(false);
  const iconClass = size === "sm" ? "h-3 w-3" : "h-3.5 w-3.5";

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard unavailable */
    }
  }

  return (
    <button
      type="button"
      onClick={() => void handleCopy()}
      aria-label={copied ? "Copied" : label}
      title={copied ? "Copied" : label}
      className={cn(
        "inline-flex shrink-0 items-center justify-center transition-colors",
        variant === "default" &&
          "rounded-md border border-foreground/15 p-1.5 text-foreground/70 hover:bg-foreground/[0.06] hover:text-foreground",
        variant === "ghost" &&
          "rounded p-1 text-foreground/50 hover:bg-foreground/[0.08] hover:text-foreground/80",
        className
      )}
    >
      {copied ? (
        <Check className={cn(iconClass, "text-emerald-400/90")} />
      ) : (
        <Copy className={iconClass} />
      )}
    </button>
  );
}
