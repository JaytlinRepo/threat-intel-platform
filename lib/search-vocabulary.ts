// Shared NL vocabulary — threat actors, tags, case/event/cluster phrases for workbench search.

import type { ClusterKind } from "./clusters";
import type { CaseSeverity, CaseStatus, EventKind } from "./types";
import type { WorkbenchEntityTab } from "./workbench-tabs";
import { OPEN_SOURCE_TAG_LIBRARY } from "./tag-library";

/** Seed-aligned threat group aliases (ids match lib/seed.ts). */
export const THREAT_GROUP_VOCAB: { id: string; phrases: string[] }[] = [
  {
    id: "tg_apt29",
    phrases: ["apt29", "apt 29", "cozy bear", "midnight blizzard", "nobelium", "unc2452"],
  },
  {
    id: "tg_volt",
    phrases: ["volt typhoon", "volt", "bronze silhouette"],
  },
  {
    id: "tg_ta505",
    phrases: ["ta505", "ta 505", "gracewire", "hive0065"],
  },
  {
    id: "tg_fin7",
    phrases: ["fin7", "fin 7", "carbon spider", "sangria tempest"],
  },
];

const CLUSTER_KIND_VOCAB: { kind: ClusterKind; phrases: string[] }[] = [
  { kind: "infrastructure", phrases: ["infrastructure", "infra", "tls fingerprint"] },
  { kind: "artifact", phrases: ["artifact", "transitive"] },
  { kind: "emergent", phrases: ["emergent", "discovered", "hidden link"] },
  { kind: "custom", phrases: ["custom rule", "custom cluster", "analyst rule"] },
  { kind: "attribution", phrases: ["attribution", "threat group overlap"] },
  { kind: "behavioral", phrases: ["behavioral", "activity window", "campaign wave"] },
  { kind: "source", phrases: ["source pipeline", "source cluster", "feed overlap"] },
];

const CASE_STATUS_VOCAB: { status: CaseStatus; phrases: string[] }[] = [
  { status: "open", phrases: ["open cases", "open case", "open"] },
  { status: "in_progress", phrases: ["in progress", "in-progress", "active cases"] },
  { status: "suspended", phrases: ["suspended", "on hold"] },
  { status: "resolved_true_positive", phrases: ["true positive", "resolved true positive", "confirmed"] },
  { status: "resolved_false_positive", phrases: ["false positive", "resolved false positive"] },
  { status: "resolved_benign_true", phrases: ["resolved benign", "benign true"] },
  { status: "resolved_scope_changed", phrases: ["scope changed"] },
  { status: "cold", phrases: ["cold case", "cold cases"] },
];

const CASE_SEVERITY_VOCAB: { severity: CaseSeverity; phrases: string[] }[] = [
  { severity: "critical", phrases: ["critical cases", "critical severity", "critical"] },
  { severity: "elevated", phrases: ["elevated", "high severity cases"] },
  { severity: "routine", phrases: ["routine", "low severity"] },
];

const EVENT_KIND_VOCAB: { kind: EventKind; phrases: string[] }[] = [
  { kind: "indicator.submitted", phrases: ["indicator submitted", "submitted", "new submission"] },
  { kind: "indicator.promoted", phrases: ["promoted", "indicator promoted"] },
  { kind: "indicator.enriched", phrases: ["enriched", "enrichment", "indicator enriched"] },
  { kind: "case.created", phrases: ["case created", "new case"] },
  { kind: "case.state_changed", phrases: ["case state", "state changed"] },
  { kind: "case.note_added", phrases: ["case note", "note added"] },
  { kind: "disposition.received", phrases: ["disposition", "blocked", "false positive disposition"] },
  { kind: "source.reliability_changed", phrases: ["source reliability", "reliability changed"] },
  { kind: "integration.paused", phrases: ["integration paused", "integration paused"] },
  { kind: "integration.resumed", phrases: ["integration resumed"] },
];

/** Tags that should stay activity/type tokens on the indicators tab. */
const INDICATOR_ACTIVITY_WORDS = new Set([
  "c2",
  "beacon",
  "scanning",
  "phishing",
  "exfiltration",
  "exfil",
  "lateral-movement",
  "command-and-control",
]);

const TAG_VOCAB: { tag: string; phrases: string[] }[] = [
  ...OPEN_SOURCE_TAG_LIBRARY.filter((e) => !INDICATOR_ACTIVITY_WORDS.has(e.tag)).map((e) => ({
    tag: e.tag,
    phrases: [e.tag, ...(e.label ? [e.label.toLowerCase()] : [])],
  })),
  { tag: "typosquat", phrases: ["typosquat", "typosquatting"] },
  { tag: "tls-fingerprint-ja3", phrases: ["ja3", "tls fingerprint"] },
];

function stripPhrases(text: string, phrases: string[]): string {
  let out = text;
  const sorted = [...phrases].sort((a, b) => b.length - a.length);
  for (const phrase of sorted) {
    const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    out = out.replace(new RegExp(`\\b${escaped}\\b`, "gi"), " ");
  }
  return out.replace(/\s+/g, " ").trim();
}

function matchPhrases<T>(
  text: string,
  vocab: { key: T; phrases: string[] }[],
  key: (item: { key: T; phrases: string[] }) => T
): T[] {
  const lower = text.toLowerCase();
  const hits: T[] = [];
  for (const entry of vocab) {
    for (const phrase of entry.phrases) {
      const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      if (new RegExp(`\\b${escaped}\\b`, "i").test(lower)) {
        const k = key(entry);
        if (!hits.includes(k)) hits.push(k);
        break;
      }
    }
  }
  return hits;
}

export function matchThreatGroupIds(text: string): string[] {
  return matchPhrases(
    text,
    THREAT_GROUP_VOCAB.map((g) => ({ key: g.id, phrases: g.phrases })),
    (e) => e.key
  );
}

export function matchTags(text: string): string[] {
  return matchPhrases(
    text,
    TAG_VOCAB.map((t) => ({ key: t.tag, phrases: t.phrases })),
    (e) => e.key
  );
}

export function matchClusterKinds(text: string): ClusterKind[] {
  return matchPhrases(
    text,
    CLUSTER_KIND_VOCAB.map((c) => ({ key: c.kind, phrases: c.phrases })),
    (e) => e.key
  );
}

export function matchCaseStatuses(text: string): CaseStatus[] {
  return matchPhrases(
    text,
    CASE_STATUS_VOCAB.map((c) => ({ key: c.status, phrases: c.phrases })),
    (e) => e.key
  );
}

export function matchCaseSeverities(text: string): CaseSeverity[] {
  return matchPhrases(
    text,
    CASE_SEVERITY_VOCAB.map((c) => ({ key: c.severity, phrases: c.phrases })),
    (e) => e.key
  );
}

export function matchEventKinds(text: string): EventKind[] {
  return matchPhrases(
    text,
    EVENT_KIND_VOCAB.map((e) => ({ key: e.kind, phrases: e.phrases })),
    (e) => e.key
  );
}

export function stripVocabularyPhrases(text: string): string {
  let out = text;
  for (const g of THREAT_GROUP_VOCAB) out = stripPhrases(out, g.phrases);
  for (const c of CLUSTER_KIND_VOCAB) out = stripPhrases(out, c.phrases);
  for (const c of CASE_STATUS_VOCAB) out = stripPhrases(out, c.phrases);
  for (const c of CASE_SEVERITY_VOCAB) out = stripPhrases(out, c.phrases);
  for (const e of EVENT_KIND_VOCAB) out = stripPhrases(out, e.phrases);
  for (const t of TAG_VOCAB) out = stripPhrases(out, t.phrases);
  return out.replace(/\s+/g, " ").trim();
}

/** Strip only threat-group and tag phrases bound on the indicators tab. */
export function stripIndicatorVocabularyPhrases(
  text: string,
  threatGroupIds: string[],
  tags: string[]
): string {
  let out = text;
  for (const id of threatGroupIds) {
    const group = THREAT_GROUP_VOCAB.find((g) => g.id === id);
    if (group) out = stripPhrases(out, group.phrases);
  }
  for (const tag of tags) {
    const entry = TAG_VOCAB.find((t) => t.tag === tag);
    if (entry) out = stripPhrases(out, entry.phrases);
  }
  return out.replace(/\s+/g, " ").trim();
}

export interface VocabularyBindings {
  threatGroupIds: string[];
  tags: string[];
  clusterKinds: ClusterKind[];
  caseStatuses: CaseStatus[];
  caseSeverities: CaseSeverity[];
  eventKinds: EventKind[];
}

export function bindVocabulary(text: string): VocabularyBindings {
  return {
    threatGroupIds: matchThreatGroupIds(text),
    tags: matchTags(text),
    clusterKinds: matchClusterKinds(text),
    caseStatuses: matchCaseStatuses(text),
    caseSeverities: matchCaseSeverities(text),
    eventKinds: matchEventKinds(text),
  };
}

/** Apply tab-relevant vocabulary bindings and return stripped remainder for substring search. */
export function bindEntityVocabulary(
  text: string,
  tab: WorkbenchEntityTab
): VocabularyBindings & { stripped: string } {
  const all = bindVocabulary(text);
  let stripped = stripVocabularyPhrases(text);

  const scoped: VocabularyBindings = {
    threatGroupIds: [],
    tags: [],
    clusterKinds: [],
    caseStatuses: [],
    caseSeverities: [],
    eventKinds: [],
  };

  if (tab === "/workbench/groups" || tab === "/workbench/campaigns") {
    scoped.threatGroupIds = all.threatGroupIds;
    scoped.tags = all.tags;
  }
  if (tab === "/workbench/groups") {
    scoped.clusterKinds = all.clusterKinds;
  }
  if (tab === "/workbench/cases") {
    scoped.caseStatuses = all.caseStatuses;
    scoped.caseSeverities = all.caseSeverities;
    scoped.threatGroupIds = all.threatGroupIds;
  }
  if (tab === "/workbench/events") {
    scoped.eventKinds = all.eventKinds;
  }

  return { ...scoped, stripped };
}

export function hasVocabularyBindings(v: VocabularyBindings): boolean {
  return (
    v.threatGroupIds.length > 0 ||
    v.tags.length > 0 ||
    v.clusterKinds.length > 0 ||
    v.caseStatuses.length > 0 ||
    v.caseSeverities.length > 0 ||
    v.eventKinds.length > 0
  );
}
