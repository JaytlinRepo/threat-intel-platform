"use client";

import { useMemo } from "react";
import Link from "next/link";
import { CollapsibleSection } from "@/components/indicators/collapsible-section";
import { EntityLink } from "@/components/shell/entity-overlay";
import { ScoreChip } from "@/components/design-system";
import { formatClusterGroupId, type ComputedCluster } from "@/lib/clusters";
import { discoveredPeers } from "@/lib/indicator-discoveries";
import type { RelatedIndicators } from "@/lib/indicator-relations";
import { computeIndicatorVerdict } from "@/lib/indicator-verdict";
import { verdictChipProps } from "@/lib/scoring";
import type { Campaign, Evidence, Indicator, Source, ThreatGroup } from "@/lib/types";

const PEER_LIMIT = 8;
const CLUSTER_PEER_LIMIT = 5;

interface RelatedPeer {
  indicator: Indicator;
  reasons: string[];
}

function buildDirectLinks(
  indicator: Indicator,
  groups: ThreatGroup[],
  campaigns: Campaign[]
) {
  const actors = indicator.threatGroupIds
    .map((id) => groups.find((g) => g.id === id))
    .filter((g): g is ThreatGroup => Boolean(g));
  const linkedCampaigns = indicator.campaignIds
    .map((id) => campaigns.find((c) => c.id === id))
    .filter((c): c is Campaign => Boolean(c));
  return { actors, linkedCampaigns };
}

function buildRelatedPeers(
  indicator: Indicator,
  related: RelatedIndicators | null,
  discoveredAssociations: ComputedCluster[],
  indicators: Indicator[],
  groups: ThreatGroup[],
  campaigns: Campaign[]
): RelatedPeer[] {
  const byId = new Map<string, Set<string>>();

  const add = (ind: Indicator, reason: string) => {
    if (ind.id === indicator.id) return;
    const reasons = byId.get(ind.id) ?? new Set<string>();
    reasons.add(reason);
    byId.set(ind.id, reasons);
  };

  const sharedActors = groups.filter((g) => indicator.threatGroupIds.includes(g.id));
  for (const peer of related?.sameThreatGroup ?? []) {
    const overlap = sharedActors.filter((g) => peer.threatGroupIds.includes(g.id));
    const label =
      overlap.length > 0
        ? `Same actor: ${overlap.map((g) => g.canonicalName).join(", ")}`
        : "Same threat actor";
    add(peer, label);
  }

  const sharedCampaigns = campaigns.filter((c) => indicator.campaignIds.includes(c.id));
  for (const peer of related?.sameCampaign ?? []) {
    const overlap = sharedCampaigns.filter((c) => peer.campaignIds.includes(c.id));
    const label =
      overlap.length > 0
        ? `Same campaign: ${overlap.map((c) => c.name).join(", ")}`
        : "Same campaign";
    add(peer, label);
  }

  for (const peer of related?.sameCluster ?? []) {
    add(peer, "Shared infrastructure group");
  }

  for (const disc of discoveredAssociations) {
    for (const peer of discoveredPeers(disc, indicator.id, indicators)) {
      add(peer, `Discovered link · ${disc.label}`);
    }
  }

  return [...byId.entries()]
    .map(([id, reasons]) => {
      const ind = indicators.find((i) => i.id === id);
      if (!ind) return null;
      return { indicator: ind, reasons: [...reasons] };
    })
    .filter((row): row is RelatedPeer => Boolean(row))
    .sort((a, b) => b.reasons.length - a.reasons.length || a.indicator.value.localeCompare(b.indicator.value))
    .slice(0, PEER_LIMIT);
}

function ClusterCard({
  cluster,
  indicatorId,
  indicators,
}: {
  cluster: ComputedCluster;
  indicatorId: string;
  indicators: Indicator[];
}) {
  const peers = cluster.indicatorIds
    .filter((id) => id !== indicatorId)
    .map((id) => indicators.find((i) => i.id === id))
    .filter((i): i is Indicator => Boolean(i))
    .slice(0, CLUSTER_PEER_LIMIT);

  return (
    <li className="rounded-md border border-foreground/10 bg-foreground/[0.02] p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <EntityLink
          kind="cluster"
          id={cluster.id}
          className="text-[14px] font-medium text-foreground hover:underline underline-offset-2"
        >
          Group #{formatClusterGroupId(cluster.groupId)} · {cluster.label}
        </EntityLink>
        <span className="text-[10px] uppercase tracking-widest text-foreground/65">
          {cluster.kind.replace(/_/g, " ")}
        </span>
      </div>
      <p className="mt-1 text-[12px] text-foreground/65">{cluster.bridge}</p>
      {peers.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {peers.map((peer) => (
            <EntityLink
              key={peer.id}
              kind="indicator"
              id={peer.id}
              className="rounded bg-foreground/[0.05] dark:bg-black/30 px-2 py-0.5 font-mono text-[11px] text-foreground/80 hover:bg-foreground/[0.08]"
            >
              {peer.value}
            </EntityLink>
          ))}
        </div>
      )}
    </li>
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
  tenantEvidence,
  sources,
}: {
  indicator: Indicator;
  threatGroups: ThreatGroup[];
  campaigns: Campaign[];
  memberClusters: ComputedCluster[];
  discoveredAssociations: ComputedCluster[];
  related: RelatedIndicators | null;
  indicators: Indicator[];
  /** Tenant evidence — used to score related indicators only. */
  tenantEvidence: Evidence[];
  sources: Record<string, Source>;
}) {
  const { actors, linkedCampaigns } = useMemo(
    () => buildDirectLinks(indicator, threatGroups, campaigns),
    [indicator, threatGroups, campaigns]
  );

  const relatedPeers = useMemo(
    () =>
      buildRelatedPeers(
        indicator,
        related,
        discoveredAssociations,
        indicators,
        threatGroups,
        campaigns
      ),
    [indicator, related, discoveredAssociations, indicators, threatGroups, campaigns]
  );

  const structuralClusters = memberClusters.filter((c) => c.kind !== "emergent");

  const hasDirectLinks = actors.length > 0 || linkedCampaigns.length > 0;
  const hasPeers = relatedPeers.length > 0;
  const hasClusters = structuralClusters.length > 0;

  if (!hasDirectLinks && !hasPeers && !hasClusters) {
    return (
      <p className="rounded-lg border border-dashed border-foreground/10 px-4 py-8 text-center text-[14px] text-foreground/60">
        No campaigns, groups, or related indicators linked to{" "}
        <span className="font-mono text-foreground/80">{indicator.value}</span> yet.
      </p>
    );
  }

  const peerOverflow =
    (related?.totalDistinct ?? 0) > relatedPeers.length
      ? related!.totalDistinct - relatedPeers.length
      : 0;

  return (
    <div className="space-y-3 pt-1">
      <p className="text-[13px] leading-relaxed text-foreground/65">
        How{" "}
        <span className="font-mono text-foreground/85">{indicator.value}</span> connects to
        campaigns, actors, groups, and other indicators in your tenant. Threat actor analysis
        lives on the <span className="text-foreground/80">Intel</span> tab.
      </p>

      {hasDirectLinks && (
        <CollapsibleSection
          title="Linked to this indicator"
          subtitle="Explicit attribution on this IOC record"
          defaultOpen
        >
          <ul className="space-y-2">
            {actors.map((group) => (
              <li key={group.id}>
                <EntityLink
                  kind="threat_group"
                  id={group.id}
                  className="flex items-center justify-between gap-3 rounded-md border border-foreground/10 bg-foreground/[0.02] px-3 py-2.5 hover:bg-foreground/[0.04]"
                >
                  <div className="min-w-0">
                    <div className="text-[14px] text-foreground">{group.canonicalName}</div>
                    <div className="mt-0.5 text-[12px] text-foreground/55 capitalize">
                      {group.motivation} · {group.origin}
                    </div>
                  </div>
                </EntityLink>
              </li>
            ))}
            {linkedCampaigns.map((campaign) => (
              <li key={campaign.id}>
                <Link
                  href={`/workbench/campaigns?q=${encodeURIComponent(campaign.name)}`}
                  className="block rounded-md border border-foreground/10 bg-foreground/[0.02] px-3 py-2.5 hover:bg-foreground/[0.04]"
                >
                  <div className="text-[14px] text-foreground">{campaign.name}</div>
                  <div className="mt-0.5 line-clamp-2 text-[12px] text-foreground/55">
                    {campaign.summary}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </CollapsibleSection>
      )}

      {hasPeers && (
        <CollapsibleSection
          title="Related indicators"
          badge={relatedPeers.length}
          subtitle="Other IOCs in your tenant that share a link with this one"
          defaultOpen
        >
          <ul className="space-y-2">
            {relatedPeers.map(({ indicator: peer, reasons }) => {
              const ev = tenantEvidence.filter((e) => e.subjectId === peer.id);
              const verdict = computeIndicatorVerdict(peer, ev, sources);
              return (
                <li key={peer.id}>
                  <EntityLink
                    kind="indicator"
                    id={peer.id}
                    className="block rounded-md border border-foreground/10 bg-foreground/[0.02] px-3 py-2.5 hover:bg-foreground/[0.04]"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="font-mono text-[13px] text-foreground truncate">
                          {peer.value}
                        </div>
                        <div className="mt-1 flex flex-wrap gap-1">
                          {reasons.map((reason) => (
                            <span
                              key={reason}
                              className="rounded-full border border-foreground/10 bg-foreground/[0.04] dark:bg-black/20 px-2 py-0.5 text-[11px] text-foreground/70"
                            >
                              {reason}
                            </span>
                          ))}
                        </div>
                      </div>
                      <ScoreChip {...verdictChipProps(verdict)} variant="compact" />
                    </div>
                  </EntityLink>
                </li>
              );
            })}
          </ul>
          {peerOverflow > 0 && (
            <p className="mt-2 text-[12px] text-foreground/55">
              +{peerOverflow} more related indicator{peerOverflow === 1 ? "" : "s"} not shown
            </p>
          )}
        </CollapsibleSection>
      )}

      {hasClusters && (
        <CollapsibleSection
          title="Infrastructure groups"
          badge={structuralClusters.length}
          subtitle="Computed clusters this indicator belongs to"
          defaultOpen={structuralClusters.length === 1}
        >
          <ul className="space-y-2">
            {structuralClusters.map((cluster) => (
              <ClusterCard
                key={cluster.id}
                cluster={cluster}
                indicatorId={indicator.id}
                indicators={indicators}
              />
            ))}
          </ul>
        </CollapsibleSection>
      )}
    </div>
  );
}
