/**
 * Associated IOC lookup — passive-DNS and vendor co-occurrence peers for the
 * open lookup session. Reads the enrichment snapshot already on the session;
 * Lookup does not store a relationship graph.
 */

import { virustotalContextFromEnrichment } from "@/lib/enrichment/virustotal-display";
import type { EnrichmentResult } from "@/lib/enrichment/types";
import { isLookupAssociationQuestion } from "../lookup-indicator-analysis";
import type { AgentLookupActiveSession } from "../lookup-research-context";
import type { AgentResearchRunContext } from "./context";
import type { AgentResearchToolResult } from "./types";
import { extractResearchPivotHints, formatResearchPivotOffer } from "../research-pivot-offer";

const MAX_ASSOCIATED_IOCS = 12;
const MAX_PEERS_IN_REPLY = 6;

function vtRelationsUrl(session: AgentLookupActiveSession): string | undefined {
  const value = encodeURIComponent(session.normalizedValue);
  switch (session.indicatorType) {
    case "ip":
      return `https://www.virustotal.com/gui/ip-address/${value}/relations`;
    case "domain":
      return `https://www.virustotal.com/gui/domain/${value}/relations`;
    case "hash_sha256":
    case "hash_md5":
      return `https://www.virustotal.com/gui/file/${value}/relations`;
    case "url":
      return `https://www.virustotal.com/gui/url/${value}/details`;
    default:
      return undefined;
  }
}

export function runAssociatedIocLookupTool(
  ctx: AgentResearchRunContext
): AgentResearchToolResult | null {
  if (!isLookupAssociationQuestion(ctx.question)) return null;

  const session = ctx.lookupSession;
  if (!session || ctx.surface !== "analyst_ide") return null;

  const enrichment = session.enrichment;
  const claims: AgentResearchToolResult["claims"] = [];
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

  const peers = collectAssociatedPeers(enrichment);
  const vtUrl = vtRelationsUrl(session);

  if (peers.length === 0) {
    return {
      toolId: "associated_ioc_lookup",
      label: "Associated IOC lookup",
      detail: value,
      claims: [
        {
          id: "associated_ioc_none",
          source: "vendor_enrichment",
          fact: `No passive-DNS or vendor co-occurrence peers in the current enrichment for **${value}**. Want me to **refresh enrichment** with VirusTotal configured, or search public reporting?`,
        },
      ],
      citations: vtUrl
        ? [{ title: `${value} · VT relations`, url: vtUrl }]
        : undefined,
    };
  }

  claims.push({
    id: "associated_ioc_summary",
    source: "vendor_enrichment",
    fact: `**${peers.length}** associated IOC${peers.length === 1 ? "" : "s"} from vendor passive DNS / co-occurrence on **${value}** (enrichment snapshot — not stored in Lookup).`,
  });

  for (const [index, peer] of peers.slice(0, MAX_ASSOCIATED_IOCS).entries()) {
    const observed = peer.observedAt ? ` · ${peer.observedAt.slice(0, 10)}` : "";
    claims.push({
      id: `associated_ioc_${index}`,
      source: peer.source,
      fact: `\`${peer.value}\` (${peer.type.replace(/_/g, " ")})${observed}`,
    });
  }

  if (peers.length > MAX_ASSOCIATED_IOCS) {
    claims.push({
      id: "associated_ioc_truncated",
      source: "vendor_enrichment",
      fact: `_…${peers.length - MAX_ASSOCIATED_IOCS} more peers in vendor data — open VirusTotal relations for the full graph._`,
    });
  }

  return {
    toolId: "associated_ioc_lookup",
    label: "Associated IOC lookup",
    detail: `${peers.length} peer${peers.length === 1 ? "" : "s"} · ${value}`,
    claims,
    citations: vtUrl ? [{ title: `${value} · VT relations`, url: vtUrl }] : undefined,
  };
}

type AssociatedPeer = {
  type: string;
  value: string;
  observedAt?: string;
  source: string;
};

function collectAssociatedPeers(enrichment: EnrichmentResult): AssociatedPeer[] {
  const seen = new Set<string>();
  const peers: AssociatedPeer[] = [];

  const push = (peer: AssociatedPeer) => {
    const key = `${peer.type}:${peer.value.toLowerCase()}`;
    if (seen.has(key)) return;
    seen.add(key);
    peers.push(peer);
  };

  const vtContext = virustotalContextFromEnrichment(enrichment, []);
  for (const peer of vtContext?.peers ?? []) {
    push({
      type: peer.type,
      value: peer.value,
      observedAt: peer.observedAt,
      source: "virustotal_passive_dns",
    });
  }

  const subjectKey = enrichment.indicatorValue.trim().toLowerCase();
  for (const source of enrichment.sources) {
    if (source.status !== "success") continue;
    for (const claim of source.claims) {
      if (claim.claimType !== "passive_dns") continue;
      for (const linked of claim.hints?.associatedIndicators ?? []) {
        push({
          type: linked.type,
          value: linked.value,
          observedAt: claim.observedAt,
          source: source.kind,
        });
      }
      const match = claim.claimSummary.match(/↔\s*(.+)$/i);
      if (match) {
        const leftRight = claim.claimSummary.match(/:\s*(.+?)\s*↔\s*(.+)$/i);
        if (leftRight) {
          const left = leftRight[1].trim();
          const right = leftRight[2].trim();
          const peerValue = left.toLowerCase() === subjectKey ? right : left;
          if (peerValue.toLowerCase() !== subjectKey) {
            const peerType =
              /^(\d{1,3}\.){3}\d{1,3}$/.test(peerValue) || /^[0-9a-fA-F:]+$/.test(peerValue)
                ? "ip"
                : "domain";
            push({
              type: peerType,
              value: peerValue,
              observedAt: claim.observedAt,
              source: source.kind,
            });
          }
        }
      }
    }
  }

  return peers;
}

/** Compact association answer — direct reply + peer list + one research-support line. */
export function formatAssociationDeliverReply(input: {
  session: AgentLookupActiveSession;
  tool: AgentResearchToolResult | undefined;
  webCitationCount: number;
}): string {
  const value = input.session.normalizedValue;

  if (!input.tool) {
    return `Open a lookup on **${value}** first — I need an enrichment snapshot to list associated IOCs.`;
  }

  if (input.tool.claims.some((claim) => claim.id === "associated_ioc_no_enrichment")) {
    return `No vendor enrichment on **${value}** yet — want me to **refresh enrichment** (VirusTotal recommended) and check passive-DNS peers?`;
  }

  const peerFacts = input.tool.claims
    .filter((claim) => /^associated_ioc_\d+$/.test(claim.id))
    .map((claim) => claim.fact);

  if (peerFacts.length === 0) {
    const support =
      input.webCitationCount > 0
        ? ` I also pulled **${input.webCitationCount}** public reference${input.webCitationCount === 1 ? "" : "s"} below — co-mentioned IOCs may appear there.`
        : "";
    return `No passive-DNS peers in current vendor enrichment for **${value}**.${support}`;
  }

  const shown = peerFacts.slice(0, MAX_PEERS_IN_REPLY);
  const extra = peerFacts.length - shown.length;
  const opener =
    peerFacts.length === 1
      ? `One IOC co-occurs with **${value}** in vendor passive DNS (not a confirmed link):`
      : `**${peerFacts.length}** IOCs co-occur with **${value}** in vendor passive DNS (not confirmed campaign links):`;

  const bullets = shown.map((fact) => `• ${fact}`);
  if (extra > 0) {
    bullets.push(`• _…${extra} more in vendor data_`);
  }

  const support =
    input.webCitationCount > 0
      ? undefined
      : "I can compare any peer you reopen side-by-side.";

  const pivotOffer = formatResearchPivotOffer(
    extractResearchPivotHints({
      claims: input.tool.claims,
      question: `associated indicators for ${value}`,
      excludeIoc: value,
    })
  );

  return [opener, bullets.join("\n"), support, pivotOffer].filter(Boolean).join("\n\n");
}
