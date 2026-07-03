"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ExternalLink,
  Globe,
  Loader2,
  RotateCw,
} from "lucide-react";
import { ideBrowseAction } from "@/lib/ide/actions";
import type { BrowseResult } from "@/lib/ide/browse";
import type { ReaderBlock } from "@/lib/ide/reader";
import { cn, relativeTime } from "@/lib/utils";

interface BrowserTabProps {
  initialUrl: string;
  onTitleChange?: (title: string) => void;
  onOpenInNewTab?: (url: string) => void;
}

function ReaderBlockView({ block }: { block: ReaderBlock }) {
  switch (block.type) {
    case "heading": {
      const size =
        block.level === 1 ? "text-[20px]" : block.level === 2 ? "text-[17px]" : "text-[15px]";
      return <h2 className={cn("font-semibold text-[#D6D8D8]", size)}>{block.text}</h2>;
    }
    case "paragraph":
      return <p className="text-[14px] leading-relaxed text-[#D6D8D8]/85">{block.text}</p>;
    case "quote":
      return (
        <blockquote className="border-l-2 border-white/15 pl-3 text-[14px] italic text-[#D6D8D8]/70">
          {block.text}
        </blockquote>
      );
    case "code":
      return (
        <pre className="overflow-x-auto rounded-md bg-white/[0.04] p-3 text-[12px] text-[#D6D8D8]/80">
          {block.text}
        </pre>
      );
    case "list":
      return (
        <ul className={cn("space-y-1 pl-5 text-[14px] text-[#D6D8D8]/85", block.ordered ? "list-decimal" : "list-disc")}>
          {block.items.map((item, index) => (
            <li key={index}>{item}</li>
          ))}
        </ul>
      );
  }
}

export function BrowserTab({ initialUrl, onTitleChange, onOpenInNewTab }: BrowserTabProps) {
  const [address, setAddress] = useState(initialUrl);
  const [page, setPage] = useState<BrowseResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const historyRef = useRef<string[]>([]);
  const indexRef = useRef(-1);
  const [canBack, setCanBack] = useState(false);
  const [canForward, setCanForward] = useState(false);
  const loadedInitial = useRef(false);

  const syncNav = useCallback(() => {
    setCanBack(indexRef.current > 0);
    setCanForward(indexRef.current < historyRef.current.length - 1);
  }, []);

  const load = useCallback(
    async (url: string, pushHistory: boolean) => {
      setBusy(true);
      setError(null);
      try {
        const result = await ideBrowseAction(url);
        setPage(result);
        setAddress(result.finalUrl);
        onTitleChange?.(result.title || result.finalUrl);
        if (pushHistory) {
          const next = historyRef.current.slice(0, indexRef.current + 1);
          next.push(result.finalUrl);
          historyRef.current = next;
          indexRef.current = next.length - 1;
        }
        syncNav();
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      } finally {
        setBusy(false);
      }
    },
    [onTitleChange, syncNav]
  );

  useEffect(() => {
    if (loadedInitial.current) return;
    loadedInitial.current = true;
    void load(initialUrl, true);
  }, [initialUrl, load]);

  function goBack() {
    if (indexRef.current <= 0) return;
    indexRef.current -= 1;
    void load(historyRef.current[indexRef.current]!, false);
  }

  function goForward() {
    if (indexRef.current >= historyRef.current.length - 1) return;
    indexRef.current += 1;
    void load(historyRef.current[indexRef.current]!, false);
  }

  function navigateInTab(url: string) {
    setAddress(url);
    void load(url, true);
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <form
        className="flex shrink-0 items-center gap-1.5 pb-3"
        onSubmit={(e) => {
          e.preventDefault();
          navigateInTab(address);
        }}
      >
        <button
          type="button"
          onClick={goBack}
          disabled={!canBack || busy}
          aria-label="Back"
          className="rounded-md p-1.5 text-[#D6D8D8]/70 hover:bg-white/[0.06] hover:text-[#D6D8D8] disabled:opacity-30"
        >
          <ArrowLeft className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={goForward}
          disabled={!canForward || busy}
          aria-label="Forward"
          className="rounded-md p-1.5 text-[#D6D8D8]/70 hover:bg-white/[0.06] hover:text-[#D6D8D8] disabled:opacity-30"
        >
          <ArrowRight className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => navigateInTab(address)}
          disabled={busy}
          aria-label="Reload"
          className="rounded-md p-1.5 text-[#D6D8D8]/70 hover:bg-white/[0.06] hover:text-[#D6D8D8] disabled:opacity-40"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <RotateCw className="h-4 w-4" />}
        </button>
        <div className="relative min-w-0 flex-1">
          <Globe className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#D6D8D8]/45" />
          <input
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="Enter a URL to research"
            spellCheck={false}
            className="w-full rounded-lg border border-white/10 bg-card py-2 pl-9 pr-3 text-[13px] outline-none focus:border-white/25"
          />
        </div>
        {page && (
          <a
            href={page.finalUrl}
            target="_blank"
            rel="noreferrer noopener"
            aria-label="Open live site in a new browser tab"
            title="Open live site"
            className="rounded-md p-1.5 text-[#D6D8D8]/70 hover:bg-white/[0.06] hover:text-[#D6D8D8]"
          >
            <ExternalLink className="h-4 w-4" />
          </a>
        )}
      </form>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {busy && !page && (
          <div className="flex min-h-[16rem] items-center justify-center">
            <Loader2 className="h-6 w-6 animate-spin text-[#D6D8D8]/60" />
          </div>
        )}

        {error && (
          <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-[13px] text-red-100/90">
            <p>{error}</p>
            <a
              href={/^https?:\/\//i.test(address) ? address : `https://${address}`}
              target="_blank"
              rel="noreferrer noopener"
              className="mt-2 inline-flex items-center gap-1 underline hover:text-white"
            >
              Open the live site instead <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        )}

        {page && !error && (
          <article className="mx-auto max-w-3xl">
            <div className="border-b border-white/[0.06] pb-4">
              {page.siteName && (
                <p className="text-[12px] uppercase tracking-[0.14em] text-[#D6D8D8]/50">
                  {page.siteName}
                </p>
              )}
              <h1 className="mt-1 text-[22px] font-semibold leading-tight text-[#D6D8D8]">
                {page.title}
              </h1>
              <p className="mt-2 break-all text-[12px] text-[#D6D8D8]/45">
                Reader view · {page.finalUrl} · fetched {relativeTime(page.fetchedAt)}
              </p>
            </div>

            <div className="mt-5 space-y-4">
              {page.blocks.map((block, index) => (
                <ReaderBlockView key={index} block={block} />
              ))}
              {page.truncated && (
                <p className="text-[12px] italic text-[#D6D8D8]/45">
                  Page truncated — open the live site for the full content.
                </p>
              )}
            </div>

            {page.links.length > 0 && (
              <div className="mt-8 border-t border-white/[0.06] pt-4">
                <h3 className="text-[12px] uppercase tracking-[0.14em] text-[#D6D8D8]/50">
                  Links on this page
                </h3>
                <ul className="mt-3 space-y-1">
                  {page.links.slice(0, 40).map((link) => (
                    <li key={link.href} className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => navigateInTab(link.href)}
                        className="min-w-0 truncate text-left text-[13px] text-sky-300/80 hover:text-sky-200 hover:underline"
                        title={link.href}
                      >
                        {link.text}
                      </button>
                      {onOpenInNewTab && (
                        <button
                          type="button"
                          onClick={() => onOpenInNewTab(link.href)}
                          aria-label="Open in new research tab"
                          title="Open in new tab"
                          className="shrink-0 text-[#D6D8D8]/40 hover:text-[#D6D8D8]"
                        >
                          <ExternalLink className="h-3 w-3" />
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </article>
        )}
      </div>
    </div>
  );
}
