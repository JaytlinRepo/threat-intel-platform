// §13.7 — computed groupings materialized as first-class entities. The
// prototype derives them from existing seeded indicators rather than running a
// background job. Same shape as the production view would produce.
//
//   Infrastructure clusters — N indicators sharing TLS JARM, registrant, or
//     hosting pattern. We approximate via activity-class + threat-group overlap
//     since the seed data doesn't carry JARM fingerprints.
//   Behavioral cohorts — indicators with similar TTPs observed close in time.
//   Source clusters — indicators arriving from the same source combination.

import type { Indicator, Source, Evidence, ThreatGroup } from "./types";

export type ClusterKind = "infrastructure" | "behavioral" | "source";

export interface ComputedCluster {
  id: string;
  kind: ClusterKind;
  /** Short human label that the bridging signal makes obvious. */
  label: string;
  /** What attribute is the bridge — surfaced in the entity page. */
  bridge: string;
  indicatorIds: string[];
  /** Earliest/latest indicator timestamps in the cluster — the "active window". */
  firstSeen: string;
  lastSeen: string;
  /** Top contributing source IDs (for source clusters; otherwise empty). */
  topSourceIds: string[];
  /** Whether any cluster member is internally observed. */
  hasInternal: boolean;
  /** Optional threat-group attribution if the bridge involves one. */
  threatGroupId?: string;
}

export function computeClusters(
  indicators: Indicator[],
  evidence: Evidence[],
  sources: Record<string, Source>,
  threatGroups: ThreatGroup[] = []
): ComputedCluster[] {
  const out: ComputedCluster[] = [];
  const groupNameById = new Map(threatGroups.map((g) => [g.id, g.canonicalName]));
  const nameFor = (gid: string) => groupNameById.get(gid) ?? gid;

  // 1) Infrastructure clusters — bridged by threat-group attribution
  //    (production: TLS JARM / SHA-1 fingerprint / common registrant)
  const byGroup: Record<string, Indicator[]> = {};
  for (const i of indicators) {
    for (const gid of i.threatGroupIds) (byGroup[gid] ||= []).push(i);
  }
  for (const [gid, items] of Object.entries(byGroup)) {
    if (items.length < 2) continue;
    const groupName = nameFor(gid);
    out.push({
      id: `cluster_infra_${gid}`,
      kind: "infrastructure",
      label: `${groupName} infrastructure`,
      bridge: `${groupName} attribution`,
      indicatorIds: items.map((i) => i.id),
      firstSeen: items.map((i) => i.createdAt).sort()[0],
      lastSeen: items.map((i) => i.createdAt).sort().slice(-1)[0],
      topSourceIds: [],
      hasInternal: items.some((i) => i.internalObservation),
      threatGroupId: gid,
    });
  }

  // 2) Behavioral cohorts — same activity class + overlapping 30-day window
  const byActivity: Record<string, Indicator[]> = {};
  for (const i of indicators) (byActivity[i.activityClass] ||= []).push(i);
  for (const [act, items] of Object.entries(byActivity)) {
    if (items.length < 3) continue;
    // Sort by createdAt, slide a 30-day window
    const sorted = [...items].sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1));
    const windowMs = 30 * 24 * 3600 * 1000;
    const windowItems: Indicator[] = [];
    for (let i = 0; i < sorted.length; i++) {
      const startT = new Date(sorted[i].createdAt).getTime();
      const group = sorted.filter(
        (s) => Math.abs(new Date(s.createdAt).getTime() - startT) <= windowMs
      );
      if (group.length >= 3 && group.length > windowItems.length) {
        windowItems.splice(0, windowItems.length, ...group);
      }
    }
    if (windowItems.length < 3) continue;
    out.push({
      id: `cluster_behav_${act}`,
      kind: "behavioral",
      label: `${humanActivity(act)} activity (30 days)`,
      bridge: `same activity class within a 30-day window`,
      indicatorIds: windowItems.map((i) => i.id),
      firstSeen: windowItems.map((i) => i.createdAt).sort()[0],
      lastSeen: windowItems.map((i) => i.createdAt).sort().slice(-1)[0],
      topSourceIds: [],
      hasInternal: windowItems.some((i) => i.internalObservation),
    });
  }

  // 3) Source clusters — indicators with two-or-more overlapping high-reliability sources
  const indSources = new Map<string, Set<string>>();
  for (const ev of evidence) {
    if (ev.subjectKind !== "indicator") continue;
    if ((sources[ev.sourceId]?.reliability ?? 0) < 0.7) continue;
    const set = indSources.get(ev.subjectId) ?? new Set<string>();
    set.add(ev.sourceId);
    indSources.set(ev.subjectId, set);
  }
  // Bucket by sorted source-set fingerprint
  const bySrcFingerprint: Record<string, string[]> = {};
  for (const [iid, set] of indSources) {
    if (set.size < 2) continue;
    const fp = [...set].sort().join("|");
    (bySrcFingerprint[fp] ||= []).push(iid);
  }
  for (const [fp, ids] of Object.entries(bySrcFingerprint)) {
    if (ids.length < 2) continue;
    const items = ids.map((id) => indicators.find((i) => i.id === id)!).filter(Boolean);
    if (items.length < 2) continue;
    const srcNames = fp.split("|").map((s) => sources[s]?.name ?? s);
    out.push({
      id: `cluster_src_${hashStr(fp)}`,
      kind: "source",
      label: `Shared source set · ${srcNames.slice(0, 2).join(" + ")}${srcNames.length > 2 ? ` +${srcNames.length - 2}` : ""}`,
      bridge: `${srcNames.length} shared high-reliability sources`,
      indicatorIds: items.map((i) => i.id),
      firstSeen: items.map((i) => i.createdAt).sort()[0],
      lastSeen: items.map((i) => i.createdAt).sort().slice(-1)[0],
      topSourceIds: fp.split("|"),
      hasInternal: items.some((i) => i.internalObservation),
    });
  }

  return out.sort((a, b) => b.indicatorIds.length - a.indicatorIds.length);
}

function humanActivity(activityClass: string): string {
  // Render activity-class enum values in human terms — the raw enum uses
  // snake_case and security-jargon abbreviations that don't read well as
  // headings (e.g. "c2" → "C2 / beaconing").
  switch (activityClass) {
    case "c2":
      return "C2 / beaconing";
    case "phishing_infrastructure":
      return "Phishing infrastructure";
    case "credential_harvesting":
      return "Credential harvesting";
    case "malware_distribution":
      return "Malware distribution";
    case "exploit_kit":
      return "Exploit kit";
    case "lateral_movement":
      return "Lateral movement";
    case "exfiltration":
      return "Exfiltration";
    case "scanning":
      return "Scanning";
    case "ddos":
      return "DDoS";
    case "unknown":
      return "Unclassified";
    default:
      return activityClass.replace(/_/g, " ");
  }
}

function hashStr(s: string): string {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return Math.abs(h).toString(36).slice(0, 6);
}
