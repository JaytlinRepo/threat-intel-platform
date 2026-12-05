"use client";

import { useEffect, useState } from "react";
import { Check, Link2, Share2 } from "lucide-react";
import { copyTextToClipboard } from "@/lib/clipboard";
import {
  canonicalShareUrl,
  facebookShareUrl,
  linkedInShareUrl,
  twitterShareUrl,
} from "@/lib/share/share-urls";
import { cn } from "@/lib/utils";

function shareButtonClass(extra?: string) {
  return cn(
    "inline-flex shrink-0 items-center gap-1.5 rounded-full border border-foreground/25 px-3 py-1.5 text-[13px] text-foreground/70 transition-colors hover:border-foreground/50 hover:text-foreground",
    extra
  );
}

export function ShareBar({
  path,
  title,
  text,
  className,
}: {
  path: string;
  title: string;
  text?: string;
  className?: string;
}) {
  const url = canonicalShareUrl(path);
  const shareText = text?.trim() || title;
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);
  const [canNativeShare, setCanNativeShare] = useState(false);

  useEffect(() => {
    setCanNativeShare(
      typeof navigator !== "undefined" && typeof navigator.share === "function"
    );
  }, []);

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

  async function handleNativeShare() {
    try {
      await navigator.share({ title, text: shareText, url });
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      await handleCopy();
    }
  }

  const copyLabel = copied ? "Link copied" : failed ? "Copy failed" : "Copy link";

  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)}>
      <button
        type="button"
        onClick={() => void handleCopy()}
        aria-label={copyLabel}
        title={copyLabel}
        className={shareButtonClass(
          failed ? "text-amber-500 dark:text-amber-400" : undefined
        )}
      >
        {copied ? (
          <Check className="h-3.5 w-3.5 text-emerald-400/90" aria-hidden />
        ) : (
          <Link2 className="h-3.5 w-3.5" aria-hidden />
        )}
        {copyLabel}
      </button>
      {canNativeShare ? (
        <button
          type="button"
          onClick={() => void handleNativeShare()}
          className={shareButtonClass()}
        >
          <Share2 className="h-3.5 w-3.5" aria-hidden />
          Share
        </button>
      ) : null}
      <a
        href={twitterShareUrl(url, `${title}`.slice(0, 200))}
        target="_blank"
        rel="noopener noreferrer"
        className={shareButtonClass()}
      >
        Post on X
      </a>
      <a
        href={linkedInShareUrl(url)}
        target="_blank"
        rel="noopener noreferrer"
        className={shareButtonClass()}
      >
        LinkedIn
      </a>
      <a
        href={facebookShareUrl(url)}
        target="_blank"
        rel="noopener noreferrer"
        className={shareButtonClass()}
      >
        Facebook
      </a>
    </div>
  );
}
