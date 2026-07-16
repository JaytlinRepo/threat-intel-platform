"use client";

import { useState } from "react";
import type { AgentToolStep } from "@/lib/agent/types";
import { cn } from "@/lib/utils";

const SHORT_TOOL_LABEL: Record<string, string> = {
  "Lookup session analyze": "Session",
  "Associated IOC lookup": "Associations",
  "MITRE / threat-group lookup": "MITRE",
  "MITRE ATT&CK lookup": "MITRE",
  "Verify research goal": "Verify",
  "Tenant case search": "Cases",
  "Tenant threat group": "Threat group",
  "Vendor enrichment": "Enrichment",
};

function shortLabel(label: string): string {
  return SHORT_TOOL_LABEL[label] ?? label.replace(/ lookup$/i, "");
}

function shortDetail(detail?: string, max = 44): string | undefined {
  if (!detail) return undefined;
  const clean = detail.replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

/** Compact footnote for tools used in a reply — one line by default. */
export function AgentToolSteps({ steps }: { steps: AgentToolStep[] }) {
  const [open, setOpen] = useState(false);
  if (!steps.length) return null;

  const summary = steps
    .map((step) => `${shortLabel(step.label)}${step.external ? " ↗" : ""}`)
    .join(" · ");
  const hasDetails = steps.some((step) => step.detail);

  return (
    <div className="mt-1.5 border-t border-foreground/10 pt-1.5">
      <button
        type="button"
        onClick={() => hasDetails && setOpen((value) => !value)}
        disabled={!hasDetails}
        className={cn(
          "max-w-full text-left text-[10px] leading-snug text-foreground/42",
          hasDetails && "cursor-pointer hover:text-foreground/58"
        )}
      >
        <span className="text-foreground/35">{hasDetails ? (open ? "▾ " : "▸ ") : null}</span>
        {summary}
      </button>
      {open && hasDetails ? (
        <ul className="mt-1 space-y-0.5 pl-2.5 text-[10px] leading-snug text-foreground/38">
          {steps.map((step) => (
            <li key={step.id} className="min-w-0 break-words [overflow-wrap:anywhere]">
              {shortLabel(step.label)}
              {step.external ? (
                <span className="ml-1 rounded bg-foreground/[0.06] dark:bg-black/40 px-1 text-[9px] uppercase tracking-wide text-foreground/45">
                  external
                </span>
              ) : null}
              {step.detail ? ` — ${shortDetail(step.detail)}` : null}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
