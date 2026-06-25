"use client";

import Link from "next/link";
import { ArrowRight, GitBranch, Layers, Users } from "lucide-react";
import { DiscoveredAssociationsSection } from "@/components/indicators/discovered-associations-section";
import { ThreatActorSnippet } from "@/components/intelligence/threat-actor-snippet";
import { EntityLink } from "@/components/shell/entity-overlay";
import { ScoreChip } from "@/components/design-system";
import { formatClusterGroupId, type ComputedCluster } from "@/lib/clusters";
import { buildIndicatorThreatActorContext } from "@/lib/indicator-threat-actor-context";
import type { RelatedIndicators } from "@/lib/indicator-relations";
import { computeVerdict, verdictChipProps } from "@/lib/scoring";
import type { Campaign, Evidence, Indicator, Source, ThreatGroup } from "@/lib/types";
import { relativeTime } from "@/lib/utils";
import { useMemo } from "react";

function ClusterMembershipList({
  clusters,
  indicatorId,
  indicators,
}: {
  clusters: ComputedCluster[];
  indicatorId: string;
  indicators: Indicator[];
}) {
  if (clusters.length === 0) return null;

  return (
    <ul className="space-y-2">
      {clusters.map((cluster) => {
        const peers = cluster.indicatorIds
          .filter((id) => id !== indicatorId)
          .map((id) => indicators.find((i) => i.id === id))
          .filter((i): i is Indicator => Boolean(i))
          .slice(0, 6);

        return (
          <li
            key={cluster.id}
            className="rounded-md border border-white/10 bg-white/[0.02] p-3"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <EntityLink
                kind="cluster"
                id={cluster.id}
                className="text-[14px] font-medium text-[#D6D8D8] hover:underline underline-offset-2"
              >
                Group #{formatClusterGroupId(cluster.groupId)} · {cluster.label}
              </EntityLink>
              <span className="text-[10px] uppercase tracking-widest text-[#D6D8D8]/50">
                {cluster.kind.replace(/_/g, " ")}
              </span>
            </div>
            <p className="mt-1 text-[12px] text-[#D6D8D8]/65">{cluster.bridge}</p>
            {peers.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {peers.map((peer) => (
                  <EntityLink
                    key={peer.id}
                    kind="indicator"
                    id={peer.id}
                    className="rounded bg-white/[0.05] px-2 py-0.5 font-mono text-[11px] text-[#D6D8D8]/80 hover:bg-white/[0.08]"
                  >
                    {peer.value}
                  </EntityLink>
                ))}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function RelatedIndicatorsList({
  related,
  evidence,
  sources,
}: {
  related: RelatedIndicators;
  evidence: Evidence[];
  sources: Record<string, Source>;
}) {
  const buckets = [
    { label: "Same threat actor", items: related.sameThreatGroup },
    { label: "Same campaign", items: related.sameCampaign },
    { label: "Same group", items: related.sameCluster },
  ].filter((b) => b.items.length > 0);

  if (buckets.length === 0) return null;

  return (
    <div className="space-y-4">
      {buckets.map((bucket) => (
        <div key={bucket.label}>
          <div className="mb-2 text-[11px] uppercase tracking-widest text-[#D6D8D8]/55">
            {bucket.label}
          </div>
          <ul className="space-y-1.5">
            {bucket.items.slice(0, 8).map((indicator) => {
              const ev = evidence.filter((e) => e.subjectId === indicator.id);
              const verdict = computeVerdict(indicator, ev, sources);
              return (
                <li key={indicator.id}>
                  <EntityLink
                    kind="indicator"
                    id={indicator.id}
                    className="flex items-center justify-between gap-3 rounded-md border border-white/10 bg-white/[0.02] px-3 py-2 hover:bg-white/[0.04]"
                  >
                    <div className="min-w-0">
                      <div className="font-mono text-[13px] text-[#D6D8D8] truncate">
                        {indicator.value}
                      </div>
                      <div className="mt-0.5 text-[12px] text-[#D6D8D8]/55 capitalize">
                        {indicator.type} · {indicator.activityClass.replace(/_/g, " ")}
                      </div>
                    </div>
                    <ScoreChip {...verdictChipProps(verdict)} variant="compact" />
                  </EntityLink>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}

export function IndicatorAssociationsTab({
  indicator,
  threatGroups,
  campaigns,
  memberClusters,
  discoveredAssociations,
  related,
  indicators,
  evidence,
  sources,
}: {
  indicator: Indicator;
  threatGroups: ThreatGroup[];
  campaigns: Campaign[];
  memberClusters: ComputedCluster[];
  discoveredAssociations: ComputedCluster[];
  related: RelatedIndicators | null;
  indicators: Indicator[];
  evidence: Evidence[];
  sources: Record<string, Source>;
}) {
  const threatActorContext = useMemo(
    () =>
      buildIndicatorThreatActorContext(
        indicator,
        evidence,
        sources,
        threatGroups,
        campaigns,
        indicators
      ),
    [indicator, evidence, sources, threatGroups, campaigns, indicators]
  );

  const attributedGroups = threatActorContext.attributions.map((a) => a.group);
  const attributedCampaigns = indicator.campaignIds
    .map((id) => campaigns.find((c) => c.id === id))
    .filter((c): c is Campaign => Boolean(c));
  const structuralClusters = memberClusters.filter((c) => c.kind !== "emergent");

  const hasAttribution =
    threatActorContext.hasContext ||
    attributedGroups.length > 0 ||
    attributedCampaigns.length > 0;
  const hasStructural = structuralClusters.length > 0;
  const hasDiscovered = discoveredAssociations.length > 0;
  const hasRelated = (related?.totalDistinct ?? 0) > 0;

  if (!hasAttribution && !hasStructural && !hasDiscovered && !hasRelated) {
    return (
      <p className="rounded-lg border border-dashed border-white/10 px-4 py-8 text-center text-[14px] text-[#D6D8D8]/60">
        No threat-actor, campaign, or group associations for this indicator yet.
      </p>
    );
  }

  return (
    <div className="space-y-5 pt-1">
      {hasAttribution && (
        <section className="rounded-lg border border-white/10 bg-white/[0.02] p-4 space-y-4">
          <div className="flex items-center gap-2 text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
            <Users className="h-3.5 w-3.5" />
            Attribution
          </div>

          {threatActorContext.attributions.map((attr) => (
            <div key={attr.group.id} className="space-y-2">
              <ThreatActorSnippet group={attr.group} />
              {attr.campaigns.map((campaign) => (
                <Link
                  key={campaign.id}
                  href={`/workbench/campaigns?q=${encodeURIComponent(campaign.name)}`}
                  className="block rounded-md border border-white/10 bg-white/[0.02] px-3 py-2 hover:bg-white/[0.04]"
                >
                  <div className="text-[13px] text-[#D6D8D8]">{campaign.name}</div>
                  <div className="mt-0.5 text-[12px] text-[#D6D8D8]/55">
                    {campaign.summary}
                  </div>
                </Link>
              ))}
              {attr.attributingSources.length > 0 && (
                <p className="text-[12px] text-[#D6D8D8]/60">
                  Sources: {attr.attributingSources.join(", ")}
                </p>
              )}
            </div>
          ))}

          {threatActorContext.malware.length > 0 && (
            <div>
              <div className="mb-2 text-[11px] uppercase tracking-widest text-[#D6D8D8]/55">
                Malware
              </div>
              <ul className="space-y-1">
                {threatActorContext.malware.map((m) => (
                  <li key={`${m.name}-${m.sourceName}`} className="text-[13px] text-[#D6D8D8]/80">
                    <span className="font-medium text-[#D6D8D8]">{m.name}</span>
                    <span className="text-[#D6D8D8]/50"> · {m.sourceName}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {attributedCampaigns
            .filter((c) => !threatActorContext.attributions.some((a) => a.campaigns.some((ac) => ac.id === c.id)))
            .map((campaign) => (
              <Link
                key={campaign.id}
                href={`/workbench/campaigns?q=${encodeURIComponent(campaign.name)}`}
                className="flex items-center justify-between gap-3 rounded-md border border-white/10 bg-white/[0.02] px-3 py-2 hover:bg-white/[0.04]"
              >
                <div className="min-w-0">
                  <div className="text-[14px] text-[#D6D8D8]">{campaign.name}</div>
                  <div className="mt-0.5 text-[12px] text-[#D6D8D8]/55">
                    Started {relativeTime(campaign.startedAt)}
                  </div>
                </div>
                <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#D6D8D8]/45" />
              </Link>
            ))}
        </section>
      )}

      {hasStructural && (
        <section className="rounded-lg border border-white/10 bg-white/[0.02] p-4">
          <div className="mb-3 flex items-center gap-2 text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
            <Layers className="h-3.5 w-3.5" />
            Groups · {structuralClusters.length}
          </div>
          <ClusterMembershipList
            clusters={structuralClusters}
            indicatorId={indicator.id}
            indicators={indicators}
          />
        </section>
      )}

      {hasDiscovered && (
        <section className="rounded-lg border border-violet-400/20 bg-violet-400/[0.03] p-4">
          <div className="mb-3 text-[12px] uppercase tracking-[0.18em] text-violet-200/80">
            Discovered associations · {discoveredAssociations.length}
          </div>
          <DiscoveredAssociationsSection
            indicatorId={indicator.id}
            discoveries={discoveredAssociations}
            indicators={indicators}
            embedded
          />
        </section>
      )}

      {hasRelated && related && (
        <section className="rounded-lg border border-white/10 bg-white/[0.02] p-4">
          <div className="mb-3 flex items-center gap-2 text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
            <GitBranch className="h-3.5 w-3.5" />
            Related indicators · {related.totalDistinct}
          </div>
          <RelatedIndicatorsList related={related} evidence={evidence} sources={sources} />
        </section>
      )}
    </div>
  );
}
