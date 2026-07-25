"use client";

import Link from "next/link";
import { Crosshair, Globe2, Shield, Skull, Swords } from "lucide-react";
import { ThreatActorSnippet } from "@/components/intelligence/threat-actor-snippet";
import { MitreTechniqueExplain } from "@/components/mitre/mitre-technique-explain";
import { EntityLink } from "@/components/shell/entity-overlay";
import { TooltipInfo } from "@/components/ui/tooltip-info";
import { lookupTechnique } from "@/lib/mitre";
import type { IndicatorThreatActorContext } from "@/lib/indicator-threat-actor-context";
import { cn } from "@/lib/utils";

const TECHNIQUE_PREVIEW = 5;
const MALWARE_PREVIEW = 4;

function TechniqueChip({ id }: { id: string }) {
  const t = lookupTechnique(id);
  return (
    <MitreTechniqueExplain
      techniqueId={id}
      name={t.name}
      variant="compact"
    />
  );
}

function ThreatActorBody({ context }: { context: IndicatorThreatActorContext }) {
  const observedTechniques = context.techniques.filter(
    (t) => t.provenance === "indicator" || t.provenance === "evidence"
  );
  const groupTechniques = context.techniques.filter((t) => t.provenance === "group");
  const techniquePreview =
    observedTechniques.length > 0 ? observedTechniques : groupTechniques;

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Link
          href="/intelligence/threat-groups"
          className="text-[12px] text-foreground/60 hover:text-foreground hover:underline underline-offset-2"
        >
          Actor catalog →
        </Link>
      </div>

      {context.nationStates.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-[13px] text-foreground/78">
          <Globe2 className="h-3.5 w-3.5 text-foreground/65" />
          <span className="text-foreground/55">Suspected origin</span>
          {context.nationStates.map((origin) => (
            <span
              key={origin}
              className="rounded-full border border-foreground/15 bg-foreground/[0.04] dark:bg-black/20 px-2 py-0.5 text-[12px] text-foreground"
            >
              {origin}
            </span>
          ))}
        </div>
      )}

      {context.attributions.length > 0 && (
        <div className="space-y-2">
          {context.attributions.map((attr) => (
            <div key={attr.group.id} className="space-y-2">
              <ThreatActorSnippet group={attr.group} />
              {(attr.campaigns.length > 0 ||
                attr.attributingSources.length > 0 ||
                attr.peerIndicatorCount > 0) && (
                <div className="ml-1 space-y-1.5 border-l border-foreground/10 pl-3 text-[12px] text-foreground/70">
                  {attr.campaigns.map((campaign) => (
                    <div key={campaign.id}>
                      <span className="text-foreground/55">Campaign · </span>
                      <Link
                        href={`/workbench/campaigns?q=${encodeURIComponent(campaign.name)}`}
                        className="text-foreground/85 hover:text-foreground hover:underline underline-offset-2"
                        title="Open in campaign catalog"
                      >
                        {campaign.name}
                      </Link>
                      <p className="mt-0.5 text-foreground/55">{campaign.summary}</p>
                    </div>
                  ))}
                  {attr.attributingSources.length > 0 && (
                    <p>
                      <span className="text-foreground/55">Attributed by </span>
                      {attr.attributingSources.join(", ")}
                    </p>
                  )}
                  {attr.peerIndicatorCount > 0 && (
                    <p>
                      <span className="text-foreground/55">
                        {attr.peerIndicatorCount} other indicator
                        {attr.peerIndicatorCount === 1 ? "" : "s"} in your tenant linked to{" "}
                      </span>
                      <EntityLink
                        kind="threat_group"
                        id={attr.group.id}
                        className="text-foreground/85 hover:underline underline-offset-2"
                      >
                        {attr.group.canonicalName}
                      </EntityLink>
                    </p>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {context.malware.length > 0 && (
        <div>
          <div className="mb-2 flex items-center gap-2 text-[11px] uppercase tracking-widest text-foreground/55">
            <Skull className="h-3.5 w-3.5" />
            Malware families
          </div>
          <ul className="space-y-1.5">
            {context.malware.slice(0, MALWARE_PREVIEW).map((m) => (
              <li
                key={`${m.name}-${m.sourceName}`}
                className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-[13px] text-foreground/82"
              >
                <span className="font-medium text-foreground">{m.name}</span>
                <span className="text-foreground/65">via {m.sourceName}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {techniquePreview.length > 0 && (
        <div>
          <div className="mb-2 flex items-center gap-2 text-[11px] uppercase tracking-widest text-foreground/55">
            <Swords className="h-3.5 w-3.5" />
            {observedTechniques.length > 0 ? "Observed techniques" : "Actor-known techniques"}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {techniquePreview.slice(0, TECHNIQUE_PREVIEW).map((t) => (
              <TechniqueChip key={t.id} id={t.id} />
            ))}
            {techniquePreview.length > TECHNIQUE_PREVIEW && (
              <span className="self-center text-[11px] text-foreground/65">
                +{techniquePreview.length - TECHNIQUE_PREVIEW} more
              </span>
            )}
          </div>
        </div>
      )}

      {context.attributions.some((a) => a.group.motivation.toLowerCase().includes("espionage")) && (
        <div className="flex items-start gap-2 rounded-md border border-foreground/10 bg-foreground/[0.02] px-3 py-2 text-[12px] text-foreground/70">
          <Shield className="mt-0.5 h-3.5 w-3.5 shrink-0 text-foreground/65" />
          <span>
            Nation-state or state-aligned espionage actors prioritize long-dwell access and
            credential theft — prioritize internal telemetry and crown-jewel exposure when
            enforcing.
          </span>
        </div>
      )}
    </div>
  );
}

export function IndicatorThreatActorSection({
  context,
  variant = "full",
  className,
}: {
  context: IndicatorThreatActorContext;
  variant?: "full" | "compact" | "embedded";
  className?: string;
}) {
  if (!context.hasContext) return null;

  if (variant === "compact") {
    const primary = context.attributions[0]?.group;
    const summaryTail =
      primary && context.summaryLine.startsWith(primary.canonicalName)
        ? context.summaryLine.slice(primary.canonicalName.length).replace(/^\s*·\s*/, "")
        : "";

    return (
      <div
        className={cn(
          "rounded-lg border border-foreground/[0.08] bg-gradient-to-b from-foreground/[0.03] to-transparent px-3 py-2.5",
          className
        )}
      >
        <div className="flex items-center gap-2 text-[11px] uppercase tracking-[0.14em] text-foreground/65">
          <Crosshair className="h-3.5 w-3.5" />
          Indicator Threat Actor
        </div>
        <p className="mt-1 text-[13px] leading-relaxed text-foreground/85">
          {primary ? (
            <>
              <EntityLink
                kind="threat_group"
                id={primary.id}
                className="font-medium text-foreground hover:underline underline-offset-2"
              >
                {primary.canonicalName}
              </EntityLink>
              {summaryTail ? <> · {summaryTail}</> : null}
            </>
          ) : (
            context.summaryLine
          )}
        </p>
      </div>
    );
  }

  if (variant === "embedded") {
    return (
      <div className={className}>
        <ThreatActorBody context={context} />
      </div>
    );
  }

  return (
    <section
      className={cn(
        "space-y-4 rounded-xl border border-foreground/[0.08] bg-gradient-to-b from-foreground/[0.03] to-transparent p-4",
        className
      )}
    >
      <div className="flex items-center gap-2">
        <div className="flex items-center gap-2 text-[12px] uppercase tracking-[0.16em] text-foreground/65">
          <Crosshair className="h-3.5 w-3.5" />
          Indicator Threat Actor
        </div>
        <TooltipInfo>
          Attribution, techniques, and malware linked to this indicator.
        </TooltipInfo>
      </div>
      <ThreatActorBody context={context} />
    </section>
  );
}
