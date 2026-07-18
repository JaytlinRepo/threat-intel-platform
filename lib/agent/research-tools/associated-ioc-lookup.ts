/**
 * Associated IOC lookup — passive-DNS / vendor co-occurrence peers, plus
 * tenant-graph relatives on the platform surface.
 */

import {
  collectRelatedIndicators,
  virustotalRelationsUrl,
} from "@/lib/enrichment/related-indicators";
import { enrichmentResultFromStoredEvidence } from "@/lib/enrichment/stored-vendor-data";
import { computeRelatedIndicators } from "@/lib/indicator-relations";
import type { Indicator } from "@/lib/types";
import { isLookupAssociationQuestion } from "../lookup-indicator-analysis";
import {
  extractIndicatorAssociations,
  hasIndicatorAssociations,
  type IndicatorAssociations,
} from "./indicator-associations";
import type { AgentLookupActiveSession } from "../lookup-research-context";
import { extractResearchPivotHints, formatResearchPivotOffer } from "../research-pivot-offer";
import { resolveSessionIndicator } from "../session-memory";
import type { AgentResearchRunContext } from "./context";
import type { AgentResearchToolResult } from "./types";

const MAX_ASSOCIATED_IOCS = 12;
const MAX_PEERS_IN_REPLY = 6;

function resolvePlatformFocusIndicator(ctx: AgentResearchRunContext): Indicator | null {
  if (!ctx.tenant) return null;
  const focused = resolveSessionIndicator(
    ctx.question,
    ctx.pageContext ?? {
      pathname: "/workbench/indicators",
      surface: "platform",
      locationLabel: "Workbench",
      narrative: "",
      overlayStack: [],
      summary: "",
    },
    ctx.tenant.indicators,
    ctx.threadFocus ?? {}
  );
  if (!focused) return null;
  return ctx.tenant.indicators.find((row) => row.id === focused.id) ?? null;
}

function buildPeerClaims(input: {
  value: string;
  peers: Array<{ value: string; type: string; observedAt?: string; source: string }>;
  summaryFact: string;
  vtUrl?: string;
  associations?: IndicatorAssociations;
}): AgentResearchToolResult {
  const associations = input.associations ?? { malwareFamilies: [], cves: [] };
  const claims: AgentResearchToolResult["claims"] = [
    {
      id: "associated_ioc_summary",
      source: "vendor_enrichment",
      fact: input.summaryFact,
    },
  ];

  // Named-family and CVE associations lead — they're the strongest attribution.
  associations.malwareFamilies.forEach((malware, index) => {
    claims.push({
      id: `assoc_malware_${index}`,
      source: "threat_feed",
      fact: `**Malware family:** ${malware.family} — ${malware.detail}`,
    });
  });
  associations.cves.forEach((cve, index) => {
    claims.push({
      id: `assoc_cve_${index}`,
      source: "platform_feeds",
      fact: `**Linked CVE:** ${cve.detail}`,
    });
  });

  for (const [index, peer] of input.peers.slice(0, MAX_ASSOCIATED_IOCS).entries()) {
    const observed = peer.observedAt ? ` · ${peer.observedAt.slice(0, 10)}` : "";
    claims.push({
      id: `associated_ioc_${index}`,
      source: peer.source,
      fact: `\`${peer.value}\` (${peer.type.replace(/_/g, " ")})${observed}`,
    });
  }

  if (input.peers.length > MAX_ASSOCIATED_IOCS) {
    claims.push({
      id: "associated_ioc_truncated",
      source: "vendor_enrichment",
      fact: `_…${input.peers.length - MAX_ASSOCIATED_IOCS} more peers — ask me to narrow or open VirusTotal relations._`,
    });
  }

  return {
    toolId: "associated_ioc_lookup",
    label: "Associated IOC lookup",
    detail: `${input.peers.length} peer${input.peers.length === 1 ? "" : "s"} · ${input.value}`,
    claims,
    citations: input.vtUrl
      ? [{ title: `${input.value} · VT relations`, url: input.vtUrl }]
      : undefined,
  };
}

function runLookupAssociatedIoc(
  ctx: AgentResearchRunContext,
  session: AgentLookupActiveSession
): AgentResearchToolResult {
  const enrichment = session.enrichment;
  const value = session.normalizedValue;

  if (!enrichment) {
    return {
      toolId: "associated_ioc_lookup",
      label: "Associated IOC lookup",
      detail: value,
      claims: [
        {
          id: "associated_ioc_no_enrichment",
          source: "lookup_enrichment",
          fact: `No vendor enrichment loaded for **${value}** — want me to **refresh enrichment** (VirusTotal key recommended) so I can list associated IOCs?`,
        },
      ],
    };
  }

  const peers = collectRelatedIndicators(enrichment);
  const associations = extractIndicatorAssociations(enrichment);
  const vtUrl = virustotalRelationsUrl(session.indicatorType, session.normalizedValue);

  if (peers.length === 0 && !hasIndicatorAssociations(associations)) {
    return {
      toolId: "associated_ioc_lookup",
      label: "Associated IOC lookup",
      detail: value,
      claims: [
        {
          id: "associated_ioc_none",
          source: "vendor_enrichment",
          fact: `No malware-family, CVE, or passive-DNS associations in the current enrichment for **${value}**. Want me to **refresh enrichment** with VirusTotal configured, or search public reporting?`,
        },
      ],
      citations: vtUrl ? [{ title: `${value} · VT relations`, url: vtUrl }] : undefined,
    };
  }

  return buildPeerClaims({
    value,
    peers,
    associations,
    vtUrl,
    summaryFact: summarizeAssociations(value, associations, peers.length),
  });
}

/** One-line summary spanning malware families, CVEs, and passive-DNS peers. */
function summarizeAssociations(
  value: string,
  associations: IndicatorAssociations,
  peerCount: number
): string {
  const bits: string[] = [];
  if (associations.malwareFamilies.length > 0) {
    bits.push(
      `**${associations.malwareFamilies.length}** malware ${
        associations.malwareFamilies.length === 1 ? "family" : "families"
      }`
    );
  }
  if (associations.cves.length > 0) {
    bits.push(`**${associations.cves.length}** linked CVE${associations.cves.length === 1 ? "" : "s"}`);
  }
  if (peerCount > 0) {
    bits.push(`**${peerCount}** passive-DNS/co-occurrence peer${peerCount === 1 ? "" : "s"}`);
  }
  return `Associations for **${value}**: ${bits.join(", ")} (enrichment snapshot — not stored in Lookup).`;
}

function runPlatformAssociatedIoc(ctx: AgentResearchRunContext): AgentResearchToolResult | null {
  const indicator = resolvePlatformFocusIndicator(ctx);
  if (!indicator || !ctx.tenant) return null;

  const value = indicator.value;
  const enrichment = enrichmentResultFromStoredEvidence(
    indicator,
    ctx.tenant.evidence,
    ctx.tenant.sources
  );
  const vendorPeers = enrichment ? collectRelatedIndicators(enrichment) : [];
  const associations = extractIndicatorAssociations(enrichment);
  const vtUrl = virustotalRelationsUrl(indicator.type, indicator.value);

  const related = computeRelatedIndicators(
    indicator,
    ctx.tenant.indicators,
    ctx.tenant.evidence,
    ctx.tenant.sources,
    ctx.tenant.threatGroups,
    []
  );
  const tenantPeers = [
    ...related.sameThreatGroup,
    ...related.sameCampaign,
    ...related.sameCluster,
  ]
    .filter(
      (row, index, all) => all.findIndex((candidate) => candidate.id === row.id) === index
    )
    .map((row) => ({
      type: row.type,
      value: row.value,
      source: "tenant_graph",
      observedAt: row.createdAt,
    }));

  const peers = [
    ...vendorPeers.map((peer) => ({
      type: peer.type,
      value: peer.value,
      source: peer.source,
      observedAt: peer.observedAt,
    })),
    ...tenantPeers.filter(
      (peer) =>
        !vendorPeers.some(
          (vendor) =>
            vendor.value.toLowerCase() === peer.value.toLowerCase() && vendor.type === peer.type
        )
    ),
  ];

  if (!enrichment && peers.length === 0 && !hasIndicatorAssociations(associations)) {
    return {
      toolId: "associated_ioc_lookup",
      label: "Associated IOC lookup",
      detail: value,
      claims: [
        {
          id: "associated_ioc_no_enrichment",
          source: "vendor_enrichment",
          fact: `No vendor enrichment or tenant-graph peers for **${value}** — want me to **enrich this indicator** so I can list passive-DNS associations?`,
        },
      ],
    };
  }

  if (peers.length === 0 && !hasIndicatorAssociations(associations)) {
    return {
      toolId: "associated_ioc_lookup",
      label: "Associated IOC lookup",
      detail: value,
      claims: [
        {
          id: "associated_ioc_none",
          source: "vendor_enrichment",
          fact: `No malware-family, CVE, passive-DNS, or tenant-related associations found for **${value}**. Want me to **enrich** again or search public reporting?`,
        },
      ],
      citations: vtUrl ? [{ title: `${value} · VT relations`, url: vtUrl }] : undefined,
    };
  }

  const vendorCount = vendorPeers.length;
  const tenantCount = peers.length - vendorCount;
  const parts = [
    associations.malwareFamilies.length > 0
      ? `${associations.malwareFamilies.length} malware ${associations.malwareFamilies.length === 1 ? "family" : "families"}`
      : null,
    associations.cves.length > 0
      ? `${associations.cves.length} linked CVE${associations.cves.length === 1 ? "" : "s"}`
      : null,
    vendorCount > 0 ? `${vendorCount} from vendor enrichment` : null,
    tenantCount > 0 ? `${tenantCount} from tenant attribution/clusters` : null,
  ].filter(Boolean);

  return buildPeerClaims({
    value,
    peers,
    associations,
    vtUrl,
    summaryFact: `Associations for **${value}**: ${parts.join("; ")}.`,
  });
}

export function runAssociatedIocLookupTool(
  ctx: AgentResearchRunContext
): AgentResearchToolResult | null {
  if (!isLookupAssociationQuestion(ctx.question)) return null;

  if (ctx.surface === "analyst_ide" || ctx.surface === "enterprise_lookup") {
    const session = ctx.lookupSession;
    if (!session) return null;
    return runLookupAssociatedIoc(ctx, session);
  }

  return runPlatformAssociatedIoc(ctx);
}

/** Compact association answer — direct reply + peer list + one research-support line. */
export function formatAssociationDeliverReply(input: {
  value: string;
  tool: AgentResearchToolResult | undefined;
  webCitationCount: number;
  /** When true, phrase refresh as platform enrich rather than Lookup refresh. */
  platform?: boolean;
}): string {
  const value = input.value;

  if (!input.tool) {
    return input.platform
      ? `Open an indicator first — I need a focused record to list associated IOCs.`
      : `Open a lookup on **${value}** first — I need an enrichment snapshot to list associated IOCs.`;
  }

  if (input.tool.claims.some((claim) => claim.id === "associated_ioc_no_enrichment")) {
    return input.platform
      ? `No vendor enrichment on **${value}** yet — want me to **enrich this indicator** and check passive-DNS peers?`
      : `No vendor enrichment on **${value}** yet — want me to **refresh enrichment** (VirusTotal recommended) and check passive-DNS peers?`;
  }

  const malwareFacts = input.tool.claims
    .filter((claim) => /^assoc_malware_\d+$/.test(claim.id))
    .map((claim) => claim.fact);
  const cveFacts = input.tool.claims
    .filter((claim) => /^assoc_cve_\d+$/.test(claim.id))
    .map((claim) => claim.fact);
  const peerFacts = input.tool.claims
    .filter((claim) => /^associated_ioc_\d+$/.test(claim.id))
    .map((claim) => claim.fact);

  if (peerFacts.length === 0 && malwareFacts.length === 0 && cveFacts.length === 0) {
    const support =
      input.webCitationCount > 0
        ? ` I also pulled **${input.webCitationCount}** public reference${input.webCitationCount === 1 ? "" : "s"} below — co-mentioned IOCs may appear there.`
        : "";
    return `No malware, CVE, or IOC associations in current data for **${value}**.${support}`;
  }

  const sections: string[] = [
    `Associations for **${value}** (attribution, not confirmed campaign links):`,
  ];

  // Named-family / CVE attribution leads.
  if (malwareFacts.length > 0 || cveFacts.length > 0) {
    const attribution = [...malwareFacts, ...cveFacts].map((fact) => `• ${fact}`);
    sections.push(attribution.join("\n"));
  }

  if (peerFacts.length > 0) {
    const shown = peerFacts.slice(0, MAX_PEERS_IN_REPLY);
    const extra = peerFacts.length - shown.length;
    const peerBullets = shown.map((fact) => `• ${fact}`);
    if (extra > 0) peerBullets.push(`• _…${extra} more in current data_`);
    sections.push(`**Related IOCs (passive DNS / co-occurrence):**\n${peerBullets.join("\n")}`);
  }

  const support =
    input.webCitationCount > 0
      ? undefined
      : input.platform
        ? "I can open any peer already in your inventory, or submit one that isn't."
        : "I can compare any peer you reopen side-by-side, or open the malware/CVE dossier.";

  const pivotOffer = formatResearchPivotOffer(
    extractResearchPivotHints({
      claims: input.tool.claims,
      question: `associated indicators for ${value}`,
      excludeIoc: value,
    })
  );

  return [...sections, support, pivotOffer].filter(Boolean).join("\n\n");
}
