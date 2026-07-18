/**
 * Snapshot of Lookup workspace state for the investigation agent.
 * Lookup has no enterprise inventory — only IOCs the user has researched.
 */

import type { EnrichmentResult } from "@/lib/enrichment/types";
import type { ActivityClass, IndicatorType } from "@/lib/types";
import { buildLookupSourceAgreement } from "@/lib/ide/verdict";
import type { LookupSessionWithVerdict } from "@/lib/ide/lookup-repository";
import type { MalwareDossier } from "@/lib/ide/malware-dossier";

/** Timestamped IOCs from the open malware-family dossier — lets the agent answer
 *  recency questions ("Cobalt Strike in the last 24 hours") from real data. */
export type AgentLookupMalwareReference = {
  printable: string;
  familyId?: string;
  /** IOC count before any time filter. */
  totalIocs: number;
  iocs: Array<{ ioc: string; iocType: string; threatType?: string; firstSeen?: string }>;
};

export type AgentLookupAssessment = {
  headline: string;
  summary: string;
  verdictLine: string;
  bullets: string[];
};

export type AgentLookupSourceAgreementSummary = {
  supporting: number;
  contradicting: number;
  total: number;
};

export type AgentLookupActiveSession = {
  sessionId: string;
  value: string;
  normalizedValue: string;
  indicatorType: IndicatorType;
  hasBrief: boolean;
  hasEnrichment: boolean;
  score?: number;
  severity?: string;
  vendorSourceCount: number;
  evidenceCount: number;
  activityClass?: ActivityClass;
  tags?: string[];
  assessment?: AgentLookupAssessment;
  sourceAgreement?: AgentLookupSourceAgreementSummary;
  /** Score was collapsed to a benign floor because detection-grade sources say
   *  clean and the malicious pull was all soft attribution/community noise. */
  noiseSuppressed?: boolean;
  /** Pre-suppression score, when noise-suppressed. */
  suppressedFromScore?: number;
  /** Vendor enrichment snapshot — used by associated_ioc_lookup (not persisted as a graph). */
  enrichment?: EnrichmentResult | null;
};
export type AgentLookupHistoryRow = {
  sessionId: string;
  value: string;
  normalizedValue: string;
  indicatorType: IndicatorType;
};

export type AgentLookupResearchContext = {
  activeTabKind: "lookup" | "compare" | "bulk" | null;
  activeSession?: AgentLookupActiveSession;
  compare?: { left: string; right: string };
  bulkValues: string[];
  recentHistory: AgentLookupHistoryRow[];
  /** A CVE or malware-family dossier the analyst is viewing (not an IOC session).
   *  Lets the agent acknowledge the open reference and offer to relate it. */
  activeReference?: { kind: "cve" | "malware"; label: string };
  /** Timestamped IOCs for an open malware dossier — powers time-window answers. */
  activeMalware?: AgentLookupMalwareReference;
};

export function buildAgentLookupResearchContext(input: {
  history: Array<{
    id: string;
    value: string;
    normalizedValue: string;
    indicatorType: IndicatorType;
  }>;
  tabs: Array<
    | {
        id: string;
        kind: "lookup";
        session: LookupSessionWithVerdict;
      }
    | { id: string; kind: "compare"; result: { left: { value: string }; right: { value: string } } }
    | {
        id: string;
        kind: "bulk";
        results: Array<{ value: string; session?: { normalizedValue: string } | null }>;
      }
    // CVE dossier tab — not an IOC session; the agent research context ignores it.
    | { id: string; kind: "cve"; title: string }
    | { id: string; kind: "malware"; title: string; dossier?: MalwareDossier | null }
  >;
  activeId: string | null;
}): AgentLookupResearchContext | null {
  const recentHistory: AgentLookupHistoryRow[] = input.history.slice(0, 12).map((row) => ({
    sessionId: row.id,
    value: row.value,
    normalizedValue: row.normalizedValue,
    indicatorType: row.indicatorType,
  }));

  const activeTab = input.tabs.find((tab) => tab.id === input.activeId);

  if (!activeTab) {
    return {
      activeTabKind: null,
      bulkValues: [],
      recentHistory,
    };
  }

  if (activeTab.kind === "lookup") {
    const session = activeTab.session;
    const vendorSourceCount = session.enrichment?.sources?.filter((s) => s.status === "success").length ?? 0;
    const agreement = buildLookupSourceAgreement(session);
    const profile = session.intelProfile;

    return {
      activeTabKind: "lookup",
      activeSession: {
        sessionId: session.id,
        value: session.value,
        normalizedValue: session.normalizedValue,
        indicatorType: session.indicatorType,
        hasBrief: Boolean(session.brief),
        hasEnrichment: Boolean(session.enrichment),
        score: session.verdictChip?.score,
        severity: session.verdictChip?.severity,
        noiseSuppressed: session.verdict?.assembly.benignConsensusCeiling != null,
        suppressedFromScore: session.verdict?.assembly.benignConsensusCeiling ?? undefined,
        vendorSourceCount,
        evidenceCount: session.verdictEvidence?.length ?? 0,
        activityClass: session.inferredActivityClass ?? undefined,
        tags: session.tags.length > 0 ? session.tags : undefined,
        assessment: profile
          ? {
              headline: profile.assessment.headline,
              summary: profile.assessment.summary,
              verdictLine: profile.assessment.verdictLine,
              bullets: profile.unifiedBullets.slice(0, 6),
            }
          : undefined,
        sourceAgreement: agreement
          ? {
              supporting: agreement.supporting,
              contradicting: agreement.contradicting,
              total: agreement.total,
            }
          : undefined,
        enrichment: session.enrichment ?? null,
      },
      bulkValues: [],
      recentHistory,
    };
  }

  if (activeTab.kind === "compare") {
    return {
      activeTabKind: "compare",
      compare: {
        left: activeTab.result.left.value,
        right: activeTab.result.right.value,
      },
      bulkValues: [],
      recentHistory,
    };
  }

  // CVE / malware dossier tab — a reference view, not an IOC session. Surface it
  // as `activeReference` so the agent is aware of the open dossier, and — for
  // malware — attach its timestamped IOCs so time-window questions can be answered.
  if (activeTab.kind === "cve" || activeTab.kind === "malware") {
    const dossier = activeTab.kind === "malware" ? activeTab.dossier : null;
    const activeMalware: AgentLookupMalwareReference | undefined =
      dossier && dossier.found
        ? {
            printable: dossier.family?.printable ?? activeTab.title,
            familyId: dossier.family?.id,
            totalIocs: dossier.totalIocs ?? dossier.iocs.length,
            iocs: dossier.iocs.map((i) => ({
              ioc: i.ioc,
              iocType: i.iocType,
              threatType: i.threatType || undefined,
              firstSeen: i.firstSeen,
            })),
          }
        : undefined;
    return {
      activeTabKind: null,
      activeReference: { kind: activeTab.kind, label: activeTab.title },
      activeMalware,
      bulkValues: [],
      recentHistory,
    };
  }

  const bulkValues = activeTab.results
    .map((row) => row.session?.normalizedValue ?? row.value)
    .filter(Boolean);

  return {
    activeTabKind: "bulk",
    bulkValues,
    recentHistory,
  };
}

/** Enterprise `/research` — single active session + history (no compare/bulk tabs). */
export function buildAgentLookupResearchFromEnterpriseSession(input: {
  session: LookupSessionWithVerdict | null;
  history: Array<{
    id: string;
    value: string;
    normalizedValue: string;
    indicatorType: IndicatorType;
  }>;
}): AgentLookupResearchContext {
  const recentHistory: AgentLookupHistoryRow[] = input.history.slice(0, 12).map((row) => ({
    sessionId: row.id,
    value: row.value,
    normalizedValue: row.normalizedValue,
    indicatorType: row.indicatorType,
  }));

  if (!input.session) {
    return {
      activeTabKind: null,
      bulkValues: [],
      recentHistory,
    };
  }

  const session = input.session;
  const vendorSourceCount =
    session.enrichment?.sources?.filter((s) => s.status === "success").length ?? 0;
  const agreement = buildLookupSourceAgreement(session);
  const profile = session.intelProfile;

  return {
    activeTabKind: "lookup",
    activeSession: {
      sessionId: session.id,
      value: session.value,
      normalizedValue: session.normalizedValue,
      indicatorType: session.indicatorType,
      hasBrief: Boolean(session.brief),
      hasEnrichment: Boolean(session.enrichment),
      score: session.verdictChip?.score,
      severity: session.verdictChip?.severity,
      noiseSuppressed: session.verdict?.assembly.benignConsensusCeiling != null,
      suppressedFromScore: session.verdict?.assembly.benignConsensusCeiling ?? undefined,
      vendorSourceCount,
      evidenceCount: session.verdictEvidence?.length ?? 0,
      activityClass: session.inferredActivityClass ?? undefined,
      tags: session.tags.length > 0 ? session.tags : undefined,
      assessment: profile
        ? {
            headline: profile.assessment.headline,
            summary: profile.assessment.summary,
            verdictLine: profile.assessment.verdictLine,
            bullets: profile.unifiedBullets.slice(0, 6),
          }
        : undefined,
      sourceAgreement: agreement
        ? {
            supporting: agreement.supporting,
            contradicting: agreement.contradicting,
            total: agreement.total,
          }
        : undefined,
      enrichment: session.enrichment ?? null,
    },
    bulkValues: [],
    recentHistory,
  };
}

export function resolveLookupValueFromText(
  question: string,
  research: AgentLookupResearchContext
): AgentLookupHistoryRow | null {
  const lower = question.toLowerCase();

  for (const row of research.recentHistory) {
    if (lower.includes(row.normalizedValue.toLowerCase()) || lower.includes(row.value.toLowerCase())) {
      return row;
    }
  }

  if (research.activeSession) {
    const active = research.activeSession;
    if (
      lower.includes(active.normalizedValue.toLowerCase()) ||
      lower.includes(active.value.toLowerCase()) ||
      /\b(this|it|current)\b/i.test(question)
    ) {
      return {
        sessionId: active.sessionId,
        value: active.value,
        normalizedValue: active.normalizedValue,
        indicatorType: active.indicatorType,
      };
    }
  }

  return null;
}
