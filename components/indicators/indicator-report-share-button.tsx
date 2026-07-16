"use client";

import { useState } from "react";
import { Check, Copy, Link2, Loader2 } from "lucide-react";
import {
  createIndicatorReportShareAction,
  revokeIndicatorReportShareAction,
} from "@/lib/indicator-report-share-actions";
import { buildIndicatorReportShareUrl } from "@/lib/indicator-report-share";
import type { IndicatorReport } from "@/lib/indicator-report";
import type { IndicatorType, Sensitivity } from "@/lib/types";

/**
 * Create / copy / revoke a public read-only permalink for an enterprise
 * indicator report. TLP:RED is rejected server-side.
 */
export function IndicatorReportShareButton({
  indicatorId,
  indicatorType,
  indicatorValue,
  report,
  sensitivity,
}: {
  indicatorId: string;
  indicatorType: IndicatorType;
  indicatorValue: string;
  report: IndicatorReport;
  sensitivity: Sensitivity;
}) {
  const [busy, setBusy] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const url = token ? buildIndicatorReportShareUrl(window.location.origin, token) : null;

  async function createLink() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const summary = await createIndicatorReportShareAction({
        indicatorId,
        indicatorType,
        indicatorValue,
        report,
        sensitivity,
      });
      setToken(summary.token);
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
      await revokeIndicatorReportShareAction(token);
      setToken(null);
      setCopied(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't revoke the link.");
    } finally {
      setBusy(false);
    }
  }

  if (!token) {
    return (
      <div className="flex flex-col gap-1">
        <button
          type="button"
          onClick={() => void createLink()}
          disabled={busy}
          className="inline-flex items-center gap-1.5 rounded-md border border-foreground/15 px-2.5 py-1.5 text-[12px] text-foreground/85 hover:border-foreground/30 disabled:opacity-60"
        >
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Link2 className="h-3.5 w-3.5" />}
          Create shareable link
        </button>
        {error && <p className="text-[11px] text-red-700 dark:text-red-200/80">{error}</p>}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => void copy()}
          className="inline-flex items-center gap-1.5 rounded-md border border-foreground/15 px-2.5 py-1.5 text-[12px] text-foreground/85 hover:border-foreground/30"
        >
          {copied ? <Check className="h-3.5 w-3.5 text-emerald-300" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? "Copied" : "Copy link"}
        </button>
        <button
          type="button"
          onClick={() => void revoke()}
          disabled={busy}
          className="inline-flex items-center gap-1.5 rounded-md border border-foreground/15 px-2.5 py-1.5 text-[12px] text-foreground/70 hover:border-foreground/30 disabled:opacity-60"
        >
          Revoke
        </button>
      </div>
      {url && (
        <p className="max-w-xs truncate font-mono text-[11px] text-foreground/55" title={url}>
          {url}
        </p>
      )}
      {error && <p className="text-[11px] text-red-700 dark:text-red-200/80">{error}</p>}
    </div>
  );
}
