"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { cn } from "@/lib/utils";

export function CopyValueButton({
  value,
  className,
  label = "Copy",
}: {
  value: string;
  className?: string;
  label?: string;
}) {
  const [copied, setCopied] = useState(false);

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
        "inline-flex shrink-0 items-center justify-center rounded-md border border-white/15 p-1.5 text-[#D6D8D8]/70 transition-colors hover:bg-white/[0.06] hover:text-[#D6D8D8]",
        className
      )}
    >
      {copied ? (
        <Check className="h-3.5 w-3.5 text-emerald-400/90" />
      ) : (
        <Copy className="h-3.5 w-3.5" />
      )}
    </button>
  );
}
