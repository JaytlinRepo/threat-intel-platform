"use client";

import { useEffect, useState } from "react";
import { Check, Copy, Link2, Loader2 } from "lucide-react";
import {
  ideCreateShareLinkAction,
  ideGetActiveShareLinkAction,
  ideRevokeShareLinkAction,
} from "@/lib/ide/actions";
import { buildShareUrl } from "@/lib/ide/lookup-share";
import type { Sensitivity } from "@/lib/types";
import { cn } from "@/lib/utils";

/**
 * Create / copy / revoke a public read-only permalink for the current lookup.
 * Hydrates an existing active link so reopening a session doesn't burn report quota.
 * TLP:RED is rejected server-side; the button surfaces that as an error.
 */
export function LookupShareButton({
  sessionId,
  sensitivity,
  disabled = false,
  onCreated,
  className,
}: {
  sessionId: string;
  sensitivity: Sensitivity;
  /** When true (e.g. report quota exhausted with no existing link), creation is blocked. */
  disabled?: boolean;
  onCreated?: () => void | Promise<void>;
  className?: string;
}) {
  const [busy, setBusy] = useState(false);
  const [hydrating, setHydrating] = useState(true);
  const [token, setToken] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const url =
    typeof window !== "undefined" && token
      ? buildShareUrl(window.location.origin, token)
      : null;

  useEffect(() => {
    let cancelled = false;
    setHydrating(true);
    setToken(null);
    setError(null);
    void ideGetActiveShareLinkAction(sessionId)
      .then((summary) => {
        if (!cancelled && summary) setToken(summary.token);
      })
      .catch(() => {
        /* no active link — fine */
      })
      .finally(() => {
        if (!cancelled) setHydrating(false);
      });
    return () => {
      cancelled = true;
    };
  }, [sessionId]);

  async function createLink() {
    if (busy || disabled || hydrating) return;
    setBusy(true);
    setError(null);
    try {
      const summary = await ideCreateShareLinkAction(sessionId, sensitivity);
      setToken(summary.token);
      await onCreated?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't create the link.");
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      setError("Couldn't copy — select and copy the link manually.");
    }
  }

  async function revoke() {
    if (!token || busy) return;
    setBusy(true);
    try {
      await ideRevokeShareLinkAction(token);
      setToken(null);
      setCopied(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't revoke the link.");
    } finally {
      setBusy(false);
    }
  }

  if (hydrating) {
    return (
      <div className={cn("flex items-center gap-1.5 text-[12px] text-foreground/50", className)}>
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
        Checking share link…
      </div>
    );
  }

  if (!token) {
    return (
      <div className={cn("flex flex-col gap-1", className)}>
        <button
          type="button"
          onClick={() => void createLink()}
          disabled={busy || disabled}
          title={
            disabled
              ? "Daily report limit reached — sharing creates a report snapshot."
              : "Create a public read-only link anyone can open"
          }
          className="inline-flex items-center gap-1.5 rounded-md border border-foreground/15 px-2.5 py-1.5 text-[12px] text-foreground/85 hover:border-foreground/30 disabled:opacity-60"
        >
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Link2 className="h-3.5 w-3.5" />}
          Share link
        </button>
        {error && <p className="text-[11px] text-red-700 dark:text-red-200/80">{error}</p>}
      </div>
    );
  }

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <div className="flex items-center gap-1.5">
        <input
          readOnly
          value={url ?? ""}
          onFocus={(e) => e.currentTarget.select()}
          aria-label="Shareable lookup URL"
          className="min-w-0 flex-1 truncate rounded-md border border-foreground/15 bg-foreground/[0.03] px-2 py-1.5 font-mono text-[11px] text-foreground/85"
        />
        <button
          type="button"
          onClick={() => void copy()}
          className="inline-flex shrink-0 items-center gap-1 rounded-md border border-foreground/15 px-2 py-1.5 text-[11px] hover:border-foreground/30"
        >
          {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <div className="flex items-center gap-2 text-[11px] text-foreground/50">
        <span>Public, read-only · expires in 90 days.</span>
        <button
          type="button"
          onClick={() => void revoke()}
          disabled={busy}
          className="underline hover:text-foreground/80 disabled:opacity-60"
        >
          Revoke
        </button>
      </div>
      {error && <p className="text-[11px] text-red-700 dark:text-red-200/80">{error}</p>}
    </div>
  );
}
