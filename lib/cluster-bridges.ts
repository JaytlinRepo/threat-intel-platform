// Evidence-backed association keys for cluster formation (§13.7).
// Deterministic extraction from claims — inspectable, not a black-box ML model.
// Production can add graph/community detection later; v1 surfaces explicit bridges.

import type { ClaimType, Evidence, Indicator } from "./types";

export type BridgeKeyKind =
  | "tls_ja3"
  | "tls_jarm"
  | "tls_cert_template"
  | "whois_registrant"
  | "passive_dns_pool"
  | "transitive_artifact";

export interface IndicatorBridgeKey {
  indicatorId: string;
  kind: BridgeKeyKind;
  /** Stable bucket id for grouping (e.g. `cert:nobelium template`). */
  key: string;
  /** Analyst-facing label for the bridge. */
  label: string;
  evidenceIds: string[];
}

const JA3_PROFILE_RE = /JA3(?: fingerprint)? matches ([^.]+)/i;
const JARM_RE = /JARM[:\s]+([a-f0-9]{64})/i;
const CERT_TEMPLATE_RE = /cert CN matches ([^,]+)/i;
const REGISTRAR_RE = /via ([A-Za-z0-9][A-Za-z0-9 .-]+?)(?:,|\.|$)/i;
const DNS_POOL_RE = /pool ([a-z0-9_-]+)/i;

function normalizeBucket(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

function pushKey(
  out: IndicatorBridgeKey[],
  indicatorId: string,
  kind: BridgeKeyKind,
  bucket: string,
  label: string,
  evidenceId: string
) {
  const key = `${kind}:${normalizeBucket(bucket)}`;
  const existing = out.find((k) => k.key === key);
  if (existing) {
    if (!existing.evidenceIds.includes(evidenceId)) {
      existing.evidenceIds.push(evidenceId);
    }
    return;
  }
  out.push({ indicatorId, kind, key, label, evidenceIds: [evidenceId] });
}

/** Extract inspectable bridge keys from one indicator's evidence (+ tags). */
export function extractIndicatorBridgeKeys(
  indicator: Indicator,
  subjectEvidence: Evidence[]
): IndicatorBridgeKey[] {
  const out: IndicatorBridgeKey[] = [];

  for (const ev of subjectEvidence) {
    if (ev.subjectKind !== "indicator" || ev.subjectId !== indicator.id) continue;

    if (ev.isTransitive && ev.bridgingEntityId) {
      pushKey(
        out,
        indicator.id,
        "transitive_artifact",
        ev.bridgingEntityId,
        `shared artifact · ${ev.bridgingEntityId}`,
        ev.id
      );
    }

    if (ev.claimType === "tls_observation") {
      const cert = ev.claimValue.match(CERT_TEMPLATE_RE);
      if (cert?.[1]) {
        pushKey(
          out,
          indicator.id,
          "tls_cert_template",
          cert[1],
          `TLS cert template · ${cert[1].trim()}`,
          ev.id
        );
      }
      const jarm = ev.claimValue.match(JARM_RE);
      if (jarm?.[1]) {
        pushKey(
          out,
          indicator.id,
          "tls_jarm",
          jarm[1],
          `TLS JARM · ${jarm[1].slice(0, 12)}…`,
          ev.id
        );
      }
    }

    if (ev.claimType === "network_telemetry") {
      const ja3 = ev.claimValue.match(JA3_PROFILE_RE);
      if (ja3?.[1]) {
        pushKey(
          out,
          indicator.id,
          "tls_ja3",
          ja3[1],
          `JA3 profile · ${ja3[1].trim()}`,
          ev.id
        );
      }
    }

    if (ev.claimType === "whois_record") {
      const registrar = ev.claimValue.match(REGISTRAR_RE);
      if (registrar?.[1]) {
        pushKey(
          out,
          indicator.id,
          "whois_registrant",
          registrar[1],
          `registrar · ${registrar[1].trim()}`,
          ev.id
        );
      }
    }

    if (ev.claimType === "passive_dns") {
      const pool = ev.claimValue.match(DNS_POOL_RE);
      if (pool?.[1]) {
        pushKey(
          out,
          indicator.id,
          "passive_dns_pool",
          pool[1],
          `passive DNS pool · ${pool[1]}`,
          ev.id
        );
      }
    }
  }

  if (indicator.tags.includes("tls-fingerprint-ja3") && !out.some((k) => k.kind === "tls_ja3")) {
    pushKey(
      out,
      indicator.id,
      "tls_ja3",
      "tagged-ja3-profile",
      "JA3 TLS profile (tagged)",
      subjectEvidence[0]?.id ?? "tag"
    );
  }

  return out;
}

export interface BridgeGroup {
  bridgeKey: string;
  bridgeKind: BridgeKeyKind;
  label: string;
  indicatorIds: string[];
  evidenceIds: string[];
}

/** Group indicators that share the same extracted bridge key (≥2 members). */
export function groupByBridgeKey(
  indicators: Indicator[],
  evidence: Evidence[]
): BridgeGroup[] {
  const evidenceBySubject = new Map<string, Evidence[]>();
  for (const ev of evidence) {
    if (ev.subjectKind !== "indicator") continue;
    const list = evidenceBySubject.get(ev.subjectId) ?? [];
    list.push(ev);
    evidenceBySubject.set(ev.subjectId, list);
  }

  const groups = new Map<string, BridgeGroup>();

  for (const indicator of indicators) {
    const keys = extractIndicatorBridgeKeys(
      indicator,
      evidenceBySubject.get(indicator.id) ?? []
    );
    for (const bridge of keys) {
      if (bridge.kind === "transitive_artifact") continue;
      const existing = groups.get(bridge.key);
      if (existing) {
        if (!existing.indicatorIds.includes(indicator.id)) {
          existing.indicatorIds.push(indicator.id);
        }
        for (const eid of bridge.evidenceIds) {
          if (!existing.evidenceIds.includes(eid)) existing.evidenceIds.push(eid);
        }
      } else {
        groups.set(bridge.key, {
          bridgeKey: bridge.key,
          bridgeKind: bridge.kind,
          label: bridge.label,
          indicatorIds: [indicator.id],
          evidenceIds: [...bridge.evidenceIds],
        });
      }
    }
  }

  return [...groups.values()].filter((g) => g.indicatorIds.length >= 2);
}

/** Connected components from transitive infrastructure_overlap edges. */
export function groupTransitiveArtifacts(
  indicators: Indicator[],
  evidence: Evidence[]
): { indicatorIds: string[]; evidenceIds: string[]; label: string }[] {
  const idSet = new Set(indicators.map((i) => i.id));
  const parent = new Map<string, string>();
  const find = (x: string): string => {
    const p = parent.get(x);
    if (!p || p === x) {
      parent.set(x, x);
      return x;
    }
    const root = find(p);
    parent.set(x, root);
    return root;
  };
  const union = (a: string, b: string) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent.set(ra, rb);
  };

  const componentEvidence = new Map<string, string[]>();
  const bridgeLabels = new Map<string, string>();

  for (const ev of evidence) {
    if (ev.subjectKind !== "indicator") continue;
    if (!ev.isTransitive || !ev.bridgingEntityId) continue;
    const from = ev.subjectId;
    const to = ev.bridgingEntityId;
    if (!idSet.has(from) || !idSet.has(to)) continue;
    union(from, to);
    const root = find(from);
    const list = componentEvidence.get(root) ?? [];
    list.push(ev.id);
    componentEvidence.set(root, list);
    if (ev.claimType === "infrastructure_overlap" as ClaimType) {
      bridgeLabels.set(root, ev.claimValue.split(".")[0] ?? "shared infrastructure artifact");
    }
  }

  const byRoot = new Map<string, Set<string>>();
  for (const id of idSet) {
    const root = find(id);
    const set = byRoot.get(root) ?? new Set<string>();
    set.add(id);
    byRoot.set(root, set);
  }

  const out: { indicatorIds: string[]; evidenceIds: string[]; label: string }[] = [];
  for (const [root, members] of byRoot) {
    if (members.size < 2) continue;
    out.push({
      indicatorIds: [...members],
      evidenceIds: componentEvidence.get(root) ?? [],
      label: bridgeLabels.get(root) ?? "transitive infrastructure overlap",
    });
  }
  return out;
}

export function hashStr(s: string): string {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return Math.abs(h).toString(36).slice(0, 8);
}
