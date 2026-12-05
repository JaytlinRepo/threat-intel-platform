"use client";

import Link from "next/link";
import { EntityLink } from "@/components/shell/entity-overlay";
import type { ContextLink } from "@/lib/indicator-open-context";
import { nonAssociationPlatformLinks } from "@/lib/indicator-association-links";
import type { IndicatorIntelProfile } from "@/lib/indicator-intel-profile";
import { ensureTerminalPeriod, formatAgentBriefProse } from "@/lib/indicator-brief-prose";
import type { IndicatorAgentBrief, IndicatorBriefSource } from "@/lib/indicator-brief-types";
import type { EntityKind } from "@/lib/entity-overlay-paths";
import {
  ArrowRight,
  Building2,
  ExternalLink,
  Loader2,
} from "lucide-react";
import { associatedFileAssessmentBullets } from "@/lib/enrichment/associated-file-context";

// Enumeration segments the assessment shouldn't re-list — malware families,
// adversaries, and ATT&CK techniques already surface as tags / on the Intel tab.
// Keep the signal ("50 community pulses"), drop the label dumps.
// Do NOT strip associated-file co-occurrence lines (hash · seen date · family).
const TAG_SEGMENT_RE =
  /^(malware(?: families?)?|adversar(?:y|ies)|actors?|threat actors?|att&ck|techniques?|ttps?|campaigns?|famil(?:y|ies))\s*:/i;

function stripTagSegments(bullet: string): string {
  const parts = bullet.split(" · ");
  if (parts.length <= 1) return bullet;
  // Keep the lead signal; drop tag-label dumps and semicolon-list enumerations
  // (pulse / sandbox / graph names) — those live in the tags and Intelligence tab.
  return parts
    .filter((p, i) => i === 0 || (!TAG_SEGMENT_RE.test(p.trim()) && !p.includes("; ")))
    .join(" · ");
}

/** Collapse repeat source citations (e.g. two "AlienVault OTX" links) to one per name. */
function dedupeByName<T extends { name: string }>(links: T[]): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const link of links) {
    const key = link.name.trim().toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(link);
  }
  return out;
}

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
    "flex items-center justify-between gap-3 rounded-lg border border-foreground/10 px-3 py-2 hover:bg-foreground/[0.04]";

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
    <li className="rounded-lg border border-foreground/10 px-3 py-2">{body}</li>
  );
}

export function IndicatorIntelBrief({
  profile,
  agentBrief,
  briefSource = "azure",
  embedded = false,
}: {
  profile: IndicatorIntelProfile;
  agentBrief: IndicatorAgentBrief | null;
  /** Who wrote the Assessment — Lookup hydrates azure only. */
  briefSource?: IndicatorBriefSource;
  /** When nested inside a parent card, skip chrome and duplicate headline. */
  embedded?: boolean;
}) {
  if (!agentBrief) return null;
  const brief = formatAgentBriefProse(agentBrief);
  const authorLabel =
    briefSource === "deterministic" ? "Vendor context" : "Investigation assistant";

  const externalBullets = profile.external.bullets;
  const associatedFileBullets = (profile.enrichmentResult?.sources ?? [])
    .filter((source) => source.status === "success" || source.status === "empty")
    .flatMap((source) => source.claims.flatMap((claim) => associatedFileAssessmentBullets(claim)));
  const rawExternalLinks =
    profile.external.sourceLinks.length > 0 ? profile.external.sourceLinks : brief.sourceLinks;
  // One row per distinct source — the assessment cites them once, at the bottom.
  const externalLinks = dedupeByName(rawExternalLinks);
  const platformLinks = nonAssociationPlatformLinks(profile.platform.links);
  // The AI summary already narrates + attributes the sources (that's the explainable
  // verdict). Bullets should be the terse, scannable facts — not a second, per-source
  // prose restatement of the same information. Prefer the deterministic vendor facts;
  // fall back to the brief's bullets only when there are no vendor facts (e.g. a
  // web-research-only brief). Always merge associated-file co-occurrence lines from
  // enrichment so hash · date · family stay visible even when the Azure brief omitted them.
  const baseBullets = externalBullets.length > 0 ? externalBullets : brief.bullets;
  const seenBullet = new Set(baseBullets.map((b) => b.toLowerCase().replace(/\s+/g, " ").trim()));
  const mergedBullets = [...baseBullets];
  for (const line of associatedFileBullets) {
    const key = line.toLowerCase().replace(/\s+/g, " ").trim();
    if (!key || seenBullet.has(key)) continue;
    seenBullet.add(key);
    mergedBullets.push(line);
  }
  const bullets = mergedBullets.map(stripTagSegments).map(ensureTerminalPeriod);

  const Wrapper = embedded ? "div" : "section";

  return (
    <Wrapper className={embedded ? undefined : "rounded-xl border border-foreground/10 overflow-hidden"}>
      {!embedded && (
        <div className="flex items-baseline justify-between gap-3 border-b border-foreground/12 px-4 py-3 md:px-5">
          <span className="text-[12px] uppercase tracking-[0.18em] text-foreground/65">
            Assessment
          </span>
          <span className="text-[12px] text-foreground/55">{authorLabel}</span>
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

        {profile.conditionalDisposition.length > 0 && (
          <div className="rounded-lg border border-foreground/10 px-3 py-2.5">
            <div className="mb-1.5 text-[11px] uppercase tracking-widest text-foreground/55">
              Where this matters most
            </div>
            <ul className="space-y-1.5 text-[14px] leading-relaxed text-foreground/85">
              {profile.conditionalDisposition.map((line) => (
                <li key={line} className="flex gap-2">
                  <span className="text-foreground/65 shrink-0">·</span>
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </div>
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
