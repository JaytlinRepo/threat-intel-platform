// Demo partner workspaces + observation matrix for consortium hub walkthroughs.

import type { Indicator, Workspace, WorkspaceObservation } from "./types";
import { REF } from "./reference-iocs";

export const HUB_DEMO_WORKSPACES: Workspace[] = [
  { id: "ws_partner_alpha", name: "Partner Alpha Financial", slug: "alpha", active: true },
  { id: "ws_partner_beta", name: "Partner Beta Credit Union", slug: "beta", active: true },
  { id: "ws_partner_gamma", name: "Partner Gamma Insurance", slug: "gamma", active: true },
];

type ObsSeed = {
  value: string;
  type: Indicator["type"];
  partners: Array<{
    workspaceId: string;
    observed: boolean;
    encounterCount: number;
    dispositionOutcome?: WorkspaceObservation["dispositionOutcome"];
    daysAgo?: number;
    firstSeenDaysAgo?: number;
  }>;
};

const now = Date.now();
const daysAgoIso = (d: number) => new Date(now - d * 86400000).toISOString();

const OBS_MATRIX: ObsSeed[] = [
  {
    value: REF.apt29C2,
    type: "ip",
    partners: [
      { workspaceId: "ws_partner_alpha", observed: true, encounterCount: 14, dispositionOutcome: "blocked", daysAgo: 0.25, firstSeenDaysAgo: 21 },
      { workspaceId: "ws_partner_beta", observed: true, encounterCount: 2, dispositionOutcome: "bypassed", daysAgo: 1, firstSeenDaysAgo: 12 },
      { workspaceId: "ws_partner_gamma", observed: false, encounterCount: 0 },
    ],
  },
  {
    value: REF.nobeliumPhishDomain,
    type: "domain",
    partners: [
      { workspaceId: "ws_partner_alpha", observed: true, encounterCount: 11, dispositionOutcome: "blocked", daysAgo: 0.8 },
      { workspaceId: "ws_partner_beta", observed: false, encounterCount: 0 },
      { workspaceId: "ws_partner_gamma", observed: false, encounterCount: 0 },
    ],
  },
  {
    value: REF.voltStaging,
    type: "ip",
    partners: [
      { workspaceId: "ws_partner_alpha", observed: false, encounterCount: 0 },
      { workspaceId: "ws_partner_beta", observed: false, encounterCount: 0 },
      { workspaceId: "ws_partner_gamma", observed: true, encounterCount: 1, dispositionOutcome: "no_encounter", daysAgo: 8 },
    ],
  },
  {
    value: REF.fin7SmishGateway,
    type: "ip",
    partners: [
      { workspaceId: "ws_partner_alpha", observed: false, encounterCount: 0 },
      { workspaceId: "ws_partner_beta", observed: true, encounterCount: 200, dispositionOutcome: "blocked", daysAgo: 5 },
      { workspaceId: "ws_partner_gamma", observed: false, encounterCount: 0 },
    ],
  },
  {
    value: REF.eicarSha256,
    type: "hash_sha256",
    partners: [
      { workspaceId: "ws_partner_alpha", observed: true, encounterCount: 0, dispositionOutcome: "no_encounter", daysAgo: 1 },
      { workspaceId: "ws_partner_beta", observed: true, encounterCount: 0, dispositionOutcome: "no_encounter", daysAgo: 1 },
      { workspaceId: "ws_partner_gamma", observed: false, encounterCount: 0 },
    ],
  },
];

let obsCounter = 0;

export function buildHubDemoObservations(indicators: Indicator[]): WorkspaceObservation[] {
  const out: WorkspaceObservation[] = [];
  const indicatorValues = new Set(indicators.map((i) => `${i.type}:${i.value}`));

  for (const seed of OBS_MATRIX) {
    if (!indicatorValues.has(`${seed.type}:${seed.value}`)) continue;
    for (const p of seed.partners) {
      obsCounter += 1;
      out.push({
        id: `wobs_demo_${obsCounter}`,
        workspaceId: p.workspaceId,
        indicatorType: seed.type,
        indicatorValue: seed.value,
        observed: p.observed,
        encounterCount: p.encounterCount,
        firstObservedAt:
          p.observed && (p.firstSeenDaysAgo !== undefined || p.daysAgo !== undefined)
            ? daysAgoIso(p.firstSeenDaysAgo ?? (p.daysAgo ?? 0) + 14)
            : undefined,
        lastObservedAt: p.observed && p.daysAgo !== undefined ? daysAgoIso(p.daysAgo) : undefined,
        dispositionOutcome: p.dispositionOutcome,
      });
    }
  }
  return out;
}
