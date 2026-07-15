"use client";

// In-platform article reader — opens a citation's article inside the app
// (extracted, distraction-free) instead of sending the user to the external
// site. "Open original" stays available for the full source.

import { useEffect, useState } from "react";
import { X, ExternalLink, Loader2, AlertCircle } from "lucide-react";
import { readArticleAction, type ReadArticleResult } from "@/lib/agent/article-actions";
import { ReaderMarkdown } from "./reader-markdown";

function hostOf(url: string): string {
  try {
    return new URL(url).host.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export function ArticleReaderModal({
  url,
  title,
  onClose,
}: {
  url: string;
  title?: string;
  onClose: () => void;
}) {
  const [result, setResult] = useState<ReadArticleResult | null>(null);

  useEffect(() => {
    let alive = true;
    setResult(null);
    void readArticleAction(url).then((res) => {
      if (alive) setResult(res);
    });
    return () => {
      alive = false;
    };
  }, [url]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const host = hostOf(url);
  const heading = (result?.ok && result.title) || title || "Article";
  const leadImage = result?.ok && result.images?.[0] ? result.images[0] : null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-foreground/10 bg-background shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-start gap-3 border-b border-foreground/10 px-5 py-3">
          <div className="min-w-0 flex-1">
            <div className="text-[11px] uppercase tracking-wide text-foreground/40">{host}</div>
            <h2 className="mt-0.5 line-clamp-2 text-[15px] font-medium text-foreground">{heading}</h2>
          </div>
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            title="Open original"
            className="inline-flex shrink-0 items-center gap-1 rounded-md border border-foreground/10 px-2 py-1 text-[11px] text-foreground/70 transition-colors hover:border-foreground/20 hover:text-foreground"
          >
            <ExternalLink className="h-3 w-3" />
            Original
          </a>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-foreground/60 transition-colors hover:bg-foreground/[0.06] hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-auto px-6 py-5">
          {!result ? (
            <div className="flex items-center justify-center gap-2 py-16 text-[13px] text-foreground/50">
              <Loader2 className="h-4 w-4 animate-spin" /> Reading the article…
            </div>
          ) : !result.ok ? (
            <div className="flex flex-col items-center gap-3 py-14 text-center">
              <AlertCircle className="h-5 w-5 text-amber-300/70" />
              <p className="max-w-sm text-[13px] text-foreground/70">
                {result.error || "Couldn't read this one in-app."}
              </p>
              <a
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-md border border-foreground/15 px-3 py-1.5 text-[13px] text-foreground/85 hover:border-foreground/30"
              >
                <ExternalLink className="h-3.5 w-3.5" /> Open the original
              </a>
            </div>
          ) : (
            <article>
              {leadImage ? (
                <img
                  src={leadImage}
                  alt=""
                  loading="lazy"
                  className="mb-4 max-h-72 w-full rounded-lg border border-foreground/10 object-cover"
                />
              ) : null}
              {result.text ? (
                <ReaderMarkdown markdown={result.text} />
              ) : (
                <p className="text-[13px] text-foreground/55">No readable text was extracted.</p>
              )}
            </article>
          )}
        </div>

        <footer className="border-t border-foreground/10 px-5 py-2 text-[11px] text-foreground/40">
          Reader view — external content extracted for convenience. Verify against your evidence
          before acting.
        </footer>
      </div>
    </div>
  );
}
