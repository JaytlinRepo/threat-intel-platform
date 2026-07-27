// Shared test harness for driving the Splunk → detect-and-alert pipeline.
// Mocks only the one fetch the adapter makes; everything downstream is the real
// production path (adapter → ingest scoring bridge → ranking → act-now alerts).
// Used by tests/splunk-pipeline-e2e.test.ts and tests/splunk-real-export.test.ts.

import { vi } from "vitest";
import { splunkEsAdapter } from "@/lib/connectors/splunk-es";
import { useStore } from "@/lib/store";
import { computeIndicatorVerdict } from "@/lib/indicator-verdict";
import { computeRelevance } from "@/lib/relevance";
import { computeIRMatches } from "@/lib/ir-match";
import { computeIndicatorCveSignal } from "@/lib/vulnerabilities/cve-indicator-signals";
import { buildIndicatorDecisionRecord } from "@/lib/indicator-decision-record";
import { evaluateIndicatorThreatFocus } from "@/lib/indicator-threat-focus";
import { isLiveQueueBucketSuppressed, LIVE_RELEVANCE_FLOOR } from "@/lib/live-dashboard";
import { deriveActNowAlerts, type RankedForAlert } from "@/lib/alerts/alert-adapter";
import type { IndicatorType } from "@/lib/types";
import type { IntelligenceAlert } from "@/lib/alerts/intelligence-alert";
import {
  splunkExportResponseBody,
  type SplunkExportRow,
} from "@/lib/connectors/fixtures/splunk-es-scenarios";
import {
  normalizeFalconDetections,
  type FalconDetection,
} from "@/lib/connectors/crowdstrike-detections";

export const SPLUNK_INTEGRATION_ID = "int_splunk";

/** The analyst workspace we attach the Splunk integration to, so its
 *  observations count as local tenant telemetry (not partner-consortium). */
export function localWorkspaceId(): string {
  const s = useStore.getState();
  const withWs = s.users.find((u) => u.workspaceId);
  return withWs?.workspaceId ?? s.currentUser().workspaceId ?? "ws_local";
}

/** Push a simulated Splunk pull through the real adapter + scoring bridge.
 *  Accepts either structured rows or a raw JSON export body (exactly the bytes
 *  Splunk's export endpoint would return). */
export async function feedSplunk(rowsOrBody: SplunkExportRow[] | string) {
  const workspaceId = localWorkspaceId();
  const s = useStore.getState();
  const body = typeof rowsOrBody === "string" ? rowsOrBody : splunkExportResponseBody(rowsOrBody);

  (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce(
    new Response(body, { status: 200, headers: { "content-type": "application/json" } })
  );

  const result = await splunkEsAdapter.pull({
    tenantId: "demo",
    workspaceId,
    config: { searchApiUrl: "https://splunk.customer.example:8089", searchToken: "simulated" },
    inventoryIndicators: s.indicators.map((i) => ({ type: i.type, value: i.value })),
  });

  const ingest = useStore.getState().ingestWorkspaceObservations({
    integrationId: SPLUNK_INTEGRATION_ID,
    observations: result.workspaceObservations ?? [],
    outcome: "success",
    durationMs: 12,
  });

  return { observations: result.workspaceObservations ?? [], ingest };
}

export interface AboveFloorRow {
  value: string;
  type: IndicatorType;
  relevance: number;
  verdict: number;
  internalObs: boolean;
}

/** Faithful mirror of useLiveDashboardQueue's ranking + aboveFloor filter, then
 *  the act-now alert engine. Reads whatever is currently in the store. */
export function rankAndAlert(): { aboveFloor: AboveFloorRow[]; alerts: IntelligenceAlert[] } {
  const s = useStore.getState();
  const user = s.currentUser();
  const sources = s.sourcesById();
  const irs = s.intelligenceRequirements;
  const groups = s.threatGroups;
  const tenantAssets = s.tenantAssets ?? [];
  const indicatorCveLinks = s.indicatorCveLinks ?? [];
  const vulnerabilities = s.vulnerabilities ?? [];
  const cveContext = { indicatorCveLinks, vulnerabilities, evidence: s.evidence };

  const ranked = s.indicators
    .filter((i) => i.state !== "deprecated")
    .map((i) => {
      const ev = s.evidence.filter((e) => e.subjectId === i.id && e.subjectKind === "indicator");
      const cveSignal = computeIndicatorCveSignal({
        indicatorId: i.id,
        indicatorCveLinks,
        vulnerabilities,
        evidence: s.evidence,
        tenantAssets,
      });
      const verdict = computeIndicatorVerdict(
        i,
        ev,
        sources,
        null,
        new Date(),
        cveSignal
      );
      const irMatches = computeIRMatches(i, irs, groups, cveContext);
      const relevance = computeRelevance({
        indicator: i,
        verdict,
        activeIRs: irs.filter((ir) => ir.active),
        analyst: user,
        irMatches,
        assetCriticality: i.activityClass === "c2" ? 0.9 : 0.5,
        threatGroupFit: i.threatGroupIds.length > 0 ? 0.85 : 0.2,
        sourceAgreement: 0.6,
        cveUrgency: cveSignal?.urgency ?? 0,
      });
      return { i, ev, verdict, relevance, cveSignal };
    });

  const aboveFloorRows = ranked.filter(
    (r) =>
      r.relevance.total >= LIVE_RELEVANCE_FLOOR &&
      // A confirmed control bypass near-vetoes noise classification (§4.6) — a
      // low vendor score can't bury a known-bad that got THROUGH our controls.
      // (Blocked/scanner noise still bucket-suppresses.)
      (r.i.internalBypassed || !isLiveQueueBucketSuppressed(r.verdict.score)) &&
      !evaluateIndicatorThreatFocus({ indicator: r.i, evidence: r.ev, sources }).suppressInThreatFocusView
  );

  const forAlert: RankedForAlert[] = aboveFloorRows.map((r) => {
    const rec = buildIndicatorDecisionRecord({
      indicator: r.i,
      evidence: r.ev,
      sources,
      tenantAssets,
      indicatorCveLinks,
      vulnerabilities,
    }).recommendation;
    return {
      i: r.i,
      verdict: { score: r.verdict.score },
      relevance: { total: r.relevance.total, irAlignment: r.relevance.irAlignment },
      cveSignal: r.cveSignal ? { kevLinked: r.cveSignal.kevLinked } : null,
      recommendation: {
        action: rec.action,
        actionLabel: rec.actionLabel,
        confidencePct: rec.confidencePct,
      },
    };
  });

  const alerts = deriveActNowAlerts(forAlert, { threatGroups: groups, tenantAssets });

  return {
    aboveFloor: aboveFloorRows.map((r) => ({
      value: r.i.value,
      type: r.i.type,
      relevance: Math.round(r.relevance.total * 100),
      verdict: r.verdict.score,
      internalObs: Boolean(r.i.internalObservation),
    })),
    alerts,
  };
}

export const CROWDSTRIKE_INTEGRATION_ID = "int_crowdstrike";

/** Same pipeline, different vendor: normalize CrowdStrike Falcon detections into
 *  the shared observation shape and run them through the identical ingest path.
 *  No fetch — the normalizer is the whole vendor-specific surface. */
export function feedCrowdStrike(detections: FalconDetection[]) {
  const workspaceId = localWorkspaceId();
  const observations = normalizeFalconDetections(detections, workspaceId);
  const ingest = useStore.getState().ingestWorkspaceObservations({
    integrationId: CROWDSTRIKE_INTEGRATION_ID,
    observations,
    outcome: "success",
    durationMs: 9,
  });
  return { observations, ingest };
}

export function indicatorByValue(value: string) {
  return useStore.getState().indicators.find((i) => i.value === value);
}

export function alertFor(alerts: IntelligenceAlert[], value: string) {
  return alerts.find((a) => a.indicatorValue === value);
}
