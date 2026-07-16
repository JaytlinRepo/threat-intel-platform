"use client";

import Link from "next/link";
import { EntityLink } from "@/components/shell/entity-overlay";
import type { ContextLink } from "@/lib/indicator-open-context";
import { nonAssociationPlatformLinks } from "@/lib/indicator-association-links";
import type { IndicatorIntelProfile } from "@/lib/indicator-intel-profile";
import type { IndicatorAgentBrief } from "@/lib/indicator-brief-types";
import { mergeBulletLists } from "@/lib/vendor-intel-snapshot";
import type { EntityKind } from "@/lib/entity-overlay-paths";
import {
  ArrowRight,
  Building2,
  ExternalLink,
  Loader2,
} from "lucide-react";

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

function PlatformLinkRow({ link }: { link: ContextLink }) {
  const entityKind = linkEntityKind(link.kind);
  const body = (
    <div className="min-w-0">
      <div className="text-[13px] text-foreground">{link.label}</div>
      {link.detail && (
        <div className="mt-0.5 text-[12px] text-foreground/60 line-clamp-1">{link.detail}</div>
      )}
    </div>
  );

  const rowClass =
    "flex items-center justify-between gap-3 rounded-md border border-foreground/10 bg-foreground/[0.02] px-3 py-2 hover:bg-foreground/[0.04]";

  if (link.kind === "case") {
    return (
      <li>
        <Link href={`/workbench/cases?selected=${encodeURIComponent(link.id)}`} className={rowClass}>
          {body}
          <ArrowRight className="h-3.5 w-3.5 shrink-0 text-foreground/65" />
        </Link>
      </li>
    );
  }
  if (link.kind === "ir") {
    return (
      <li>
        <Link href={`/intelligence/requirements/${encodeURIComponent(link.id)}`} className={rowClass}>
          {body}
          <ArrowRight className="h-3.5 w-3.5 shrink-0 text-foreground/65" />
        </Link>
      </li>
    );
  }
  if (link.kind === "campaign") {
    return (
      <li>
        <Link
          href={`/workbench/campaigns?q=${encodeURIComponent(link.label)}`}
          className={rowClass}
        >
          {body}
          <ArrowRight className="h-3.5 w-3.5 shrink-0 text-foreground/65" />
        </Link>
      </li>
    );
  }
  if (entityKind) {
    return (
      <li>
        <EntityLink kind={entityKind} id={link.id} className={rowClass}>
          {body}
          <ArrowRight className="h-3.5 w-3.5 shrink-0 text-foreground/65" />
        </EntityLink>
      </li>
    );
  }
  return (
    <li className="rounded-md border border-foreground/10 bg-foreground/[0.02] px-3 py-2">{body}</li>
  );
}

export function IndicatorIntelBrief({
  profile,
  agentBrief,
  embedded = false,
}: {
  profile: IndicatorIntelProfile;
  agentBrief: IndicatorAgentBrief | null;
  /** When nested inside a parent card, skip chrome and duplicate headline. */
  embedded?: boolean;
}) {
  const brief = agentBrief;
  if (!brief) return null;

  const externalBullets = profile.external.bullets;
  const externalLinks = profile.external.sourceLinks.length > 0 ? profile.external.sourceLinks : brief.sourceLinks;
  const platformLinks = nonAssociationPlatformLinks(profile.platform.links);
  const bullets = mergeBulletLists(brief.bullets, externalBullets);

  const Wrapper = embedded ? "div" : "section";

  return (
    <Wrapper className={embedded ? undefined : "rounded-xl border border-foreground/10 bg-foreground/[0.02] overflow-hidden"}>
      {!embedded && (
        <div className="border-b border-foreground/12 px-4 py-3 md:px-5">
          <span className="text-[12px] uppercase tracking-[0.18em] text-foreground/65">
            Assessment
          </span>
        </div>
      )}

      <div className="space-y-4 p-4 md:p-5">
        <div className="space-y-2">
          {!embedded && (
            <h3 className="text-[17px] font-medium text-foreground">{brief.headline}</h3>
          )}
          <p className="text-[14px] leading-relaxed text-foreground/85">{brief.summary}</p>
        </div>

        {(bullets.length > 0 || profile.external.loading) && (
          <ul className="space-y-1.5 text-[14px] leading-relaxed text-foreground/85">
            {bullets.map((line) => (
              <li key={line} className="flex gap-2">
                <span className="text-foreground/65 shrink-0">·</span>
                <span>{line}</span>
              </li>
            ))}
            {profile.external.loading && externalBullets.length === 0 && (
              <li className="flex items-center gap-2 text-foreground/55">
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
                <span>Loading vendor findings…</span>
              </li>
            )}
          </ul>
        )}

        {externalLinks.length > 0 && (
          <p className="text-[12px] text-foreground/65">
            {externalLinks.map((link, i) => (
              <span key={link.href}>
                {i > 0 && " · "}
                <a
                  href={link.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-0.5 text-foreground/55 hover:text-foreground/75 hover:underline underline-offset-2"
                >
                  {link.name}
                  <ExternalLink className="h-3 w-3" />
                </a>
              </span>
            ))}
          </p>
        )}

        {platformLinks.length > 0 && (
          <div>
            <div className="mb-2 flex items-center gap-2 text-[11px] uppercase tracking-widest text-foreground/55">
              <Building2 className="h-3.5 w-3.5" />
              In your platform
            </div>
            <ul className="space-y-1.5">
              {platformLinks.map((link) => (
                <PlatformLinkRow key={`${link.kind}-${link.id}`} link={link} />
              ))}
            </ul>
          </div>
        )}

      </div>
    </Wrapper>
  );
}
