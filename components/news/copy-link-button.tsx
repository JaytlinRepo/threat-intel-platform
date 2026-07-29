"use client";

import { useState } from "react";
import { Check, Link2 } from "lucide-react";
import { copyTextToClipboard } from "@/lib/clipboard";
import { cn } from "@/lib/utils";

/**
 * Shareable-permalink affordance for a news article. Copies the absolute
 * post URL so it can be pasted anywhere; falls back to the passed-in value
 * (which is already an absolute canonical URL) when the Clipboard API is
 * unavailable.
 */
export function CopyLinkButton({
  url,
  className,
}: {
  url: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);

  async function handleCopy() {
    const ok = await copyTextToClipboard(url);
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

  const label = copied ? "Link copied" : failed ? "Copy failed" : "Copy link";

  return (
    <button
      type="button"
      onClick={() => void handleCopy()}
      aria-label={label}
      title={label}
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-full border border-foreground/25 px-3 py-1.5 text-[13px] text-foreground/70 transition-colors hover:border-foreground/50 hover:text-foreground",
        failed && "text-amber-500 dark:text-amber-400",
        className
      )}
    >
      {copied ? (
        <Check className="h-3.5 w-3.5 text-emerald-400/90" aria-hidden />
      ) : (
        <Link2 className="h-3.5 w-3.5" aria-hidden />
      )}
      {label}
    </button>
  );
}
