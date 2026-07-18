"use client";

import { ArrowUpRight } from "lucide-react";
import type { AgentCardData, AgentCardSeverity } from "@/lib/agent/inline-card";
import { cn } from "@/lib/utils";

const SEVERITY_STYLES: Record<AgentCardSeverity, string> = {
  critical: "bg-rose-500/15 text-rose-500 dark:text-rose-300",
  high: "bg-orange-500/15 text-orange-500 dark:text-orange-300",
  medium: "bg-amber-500/15 text-amber-600 dark:text-amber-300",
  low: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300",
  benign: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300",
  unknown: "bg-foreground/10 text-foreground/60",
};

/** Renders a structured agent card (from a ```vx-card block). */
export function AgentInlineCard({ card }: { card: AgentCardData }) {
  const body = (
    <>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-[13px] font-semibold text-foreground">{card.title}</p>
          {card.subtitle ? (
            <p className="mt-0.5 text-[12px] text-foreground/60">{card.subtitle}</p>
          ) : null}
        </div>
        {typeof card.score === "number" || card.severity ? (
          <div className="flex shrink-0 items-center gap-1.5">
            {typeof card.score === "number" ? (
              <span className="tabular-nums text-[15px] font-semibold text-foreground">
                {card.score}
              </span>
            ) : null}
            {card.severity ? (
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide",
                  SEVERITY_STYLES[card.severity]
                )}
              >
                {card.severity}
              </span>
            ) : null}
          </div>
        ) : null}
      </div>

      {card.tags && card.tags.length > 0 ? (
        <div className="mt-2.5 flex flex-wrap gap-1">
          {card.tags.map((tag) => (
            <span
              key={tag}
              className="rounded border border-foreground/10 bg-foreground/[0.03] px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-foreground/60"
            >
              {tag}
            </span>
          ))}
        </div>
      ) : null}

      {card.href ? (
        <div className="mt-2.5 inline-flex items-center gap-1 text-[12px] font-medium text-foreground/70 group-hover:text-foreground">
          Open <ArrowUpRight className="h-3.5 w-3.5" />
        </div>
      ) : null}
    </>
  );

  const shell =
    "my-1.5 block rounded-xl border border-foreground/[0.08] bg-gradient-to-b from-foreground/[0.03] to-transparent p-3";

  if (card.href) {
    const external = /^https?:\/\//i.test(card.href);
    return (
      <a
        href={card.href}
        {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
        className={cn(shell, "group transition-colors hover:border-foreground/20")}
      >
        {body}
      </a>
    );
  }
  return <div className={shell}>{body}</div>;
}
