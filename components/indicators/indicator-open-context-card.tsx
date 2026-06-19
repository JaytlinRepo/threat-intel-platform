"use client";

import Link from "next/link";
import { EntityLink } from "@/components/shell/entity-overlay";
import type { ContextLink, IndicatorOpenContext } from "@/lib/indicator-open-context";
import type { EntityKind } from "@/lib/entity-overlay-paths";
import { Sparkles, ArrowRight } from "lucide-react";

function linkEntityKind(kind: ContextLink["kind"]): EntityKind | null {
  switch (kind) {
    case "threat_group":
      return "threat_group";
    case "cluster":
      return "cluster";
    case "indicator":
      return "indicator";
    default:
      return null;
  }
}

function ContextLinkRow({ link }: { link: ContextLink }) {
  const entityKind = linkEntityKind(link.kind);
  const body = (
    <div className="min-w-0">
      <div className="text-[14px] text-[#D6D8D8]">{link.label}</div>
      {link.detail && (
        <div className="mt-0.5 text-[12px] text-[#D6D8D8]/65 line-clamp-2">{link.detail}</div>
      )}
    </div>
  );

  if (link.kind === "case") {
    return (
      <li>
        <Link
          href={`/workbench/cases?selected=${encodeURIComponent(link.id)}`}
          className="flex items-center justify-between gap-3 rounded-md border border-white/10 bg-white/[0.02] px-3 py-2 hover:bg-white/[0.04]"
        >
          {body}
          <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#D6D8D8]/55" />
        </Link>
      </li>
    );
  }

  if (link.kind === "ir") {
    return (
      <li>
        <Link
          href={`/intelligence/requirements/${encodeURIComponent(link.id)}`}
          className="flex items-center justify-between gap-3 rounded-md border border-white/10 bg-white/[0.02] px-3 py-2 hover:bg-white/[0.04]"
        >
          {body}
          <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#D6D8D8]/55" />
        </Link>
      </li>
    );
  }

  if (link.kind === "campaign") {
    return (
      <li>
        <Link
          href={`/workbench/campaigns?q=${encodeURIComponent(link.label)}`}
          className="flex items-center justify-between gap-3 rounded-md border border-white/10 bg-white/[0.02] px-3 py-2 hover:bg-white/[0.04]"
        >
          {body}
          <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#D6D8D8]/55" />
        </Link>
      </li>
    );
  }

  if (entityKind) {
    return (
      <li>
        <EntityLink
          kind={entityKind}
          id={link.id}
          className="flex items-center justify-between gap-3 rounded-md border border-white/10 bg-white/[0.02] px-3 py-2 hover:bg-white/[0.04]"
        >
          {body}
          <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#D6D8D8]/55" />
        </EntityLink>
      </li>
    );
  }

  return (
    <li className="rounded-md border border-white/10 bg-white/[0.02] px-3 py-2">
      {body}
    </li>
  );
}

export function IndicatorOpenContextCard({ context }: { context: IndicatorOpenContext }) {
  return (
    <section className="rounded-xl border border-sky-400/25 bg-sky-400/[0.04] p-4 md:p-5 space-y-4">
      <div className="flex items-start gap-2">
        <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-sky-300/90" />
        <div className="min-w-0 space-y-2">
          <div className="text-[12px] uppercase tracking-[0.18em] text-sky-200/80">
            Open context
          </div>
          <h3 className="text-[17px] font-medium text-[#D6D8D8]">{context.headline}</h3>
          <p className="text-[14px] leading-relaxed text-[#D6D8D8]/85">{context.summary}</p>
          <p className="font-mono text-[13px] text-[#D6D8D8]/75">{context.verdictLine}</p>
        </div>
      </div>

      {context.reasoning.length > 0 && (
        <div>
          <div className="text-[11px] uppercase tracking-widest text-[#D6D8D8]/55 mb-2">
            Why this score
          </div>
          <ul className="space-y-1.5 text-[13px] leading-relaxed text-[#D6D8D8]/80">
            {context.reasoning.map((line) => (
              <li key={line} className="flex gap-2">
                <span className="text-[#D6D8D8]/45">·</span>
                <span>{line}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {context.enrichmentLines.length > 0 && (
        <div>
          <div className="text-[11px] uppercase tracking-widest text-[#D6D8D8]/55 mb-2">
            Vendor context on file
          </div>
          <ul className="space-y-1 text-[13px] text-[#D6D8D8]/80">
            {context.enrichmentLines.map((line) => (
              <li key={line} className="flex gap-2">
                <span className="text-[#D6D8D8]/45">·</span>
                <span>{line}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {context.links.length > 0 && (
        <div>
          <div className="text-[11px] uppercase tracking-widest text-[#D6D8D8]/55 mb-2">
            In your platform
          </div>
          <ul className="space-y-1.5">
            {context.links.map((link) => (
              <ContextLinkRow key={`${link.kind}-${link.id}`} link={link} />
            ))}
          </ul>
        </div>
      )}

      {context.suggestedActions.length > 0 && (
        <div>
          <div className="text-[11px] uppercase tracking-widest text-[#D6D8D8]/55 mb-2">
            Suggested next steps
          </div>
          <ul className="flex flex-wrap gap-2">
            {context.suggestedActions.map((action) => (
              <li
                key={action}
                className="rounded-full border border-white/15 bg-white/[0.03] px-3 py-1 text-[12px] text-[#D6D8D8]/80"
              >
                {action}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
