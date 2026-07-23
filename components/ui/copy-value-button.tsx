"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { copyTextToClipboard } from "@/lib/clipboard";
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
  const [failed, setFailed] = useState(false);
  const iconClass = size === "sm" ? "h-3 w-3" : "h-3.5 w-3.5";

  async function handleCopy() {
    const ok = await copyTextToClipboard(value);
    if (ok) {
      setFailed(false);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      return;
    }
    setCopied(false);
    setFailed(true);
    setTimeout(() => setFailed(false), 2000);
  }

  const statusLabel = copied ? "Copied" : failed ? "Copy failed" : label;

  return (
    <button
      type="button"
      onClick={() => void handleCopy()}
      aria-label={statusLabel}
      title={statusLabel}
      className={cn(
        "inline-flex shrink-0 items-center justify-center transition-colors",
        variant === "default" &&
          "rounded-md border border-foreground/15 p-1.5 text-foreground/70 hover:bg-foreground/[0.06] hover:text-foreground",
        variant === "ghost" &&
          "rounded p-1 text-foreground/50 hover:bg-foreground/[0.08] hover:text-foreground/80",
        failed && "text-amber-500 dark:text-amber-400",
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
