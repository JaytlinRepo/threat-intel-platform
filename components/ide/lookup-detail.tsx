"use client";

import { useState } from "react";
import { SourceResourcesView } from "@/components/enrichment/source-resources-view";
import { MitrePanel } from "@/components/ide/mitre-panel";
import { useIdeLookup } from "@/components/ide/ide-lookup-context";
import { ScoreChip } from "@/components/design-system";
import { IndicatorTraitsStrip } from "@/components/indicators/indicator-traits-strip";
import { IndicatorIntelBrief } from "@/components/indicators/indicator-intel-brief";
import { IndicatorBriefThinkingBlock } from "@/components/indicators/indicator-brief-thinking-block";
import { IndicatorReportPreview } from "@/components/indicators/indicator-report-preview";
import { LookupCommunityRemarks } from "@/components/ide/lookup-community-remarks";
import { useIdeBrief } from "@/components/ide/use-ide-brief";
import { ideGenerateReportAction, ideSaveNotesAction } from "@/lib/ide/actions";
import { buildIdeOpenContext } from "@/lib/ide/open-context";
import type { LookupSessionWithVerdict } from "@/lib/ide/lookup-repository";
import { cn, relativeTime } from "@/lib/utils";

type DetailTab = "overview" | "intelligence" | "attack" | "reports";

const DETAIL_TABS: { id: DetailTab; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "intelligence", label: "Intelligence" },
  { id: "attack", label: "ATT&CK" },
  { id: "reports", label: "Reports" },
];

export function LookupDetail({ session }: { session: LookupSessionWithVerdict }) {
  const lookup = useIdeLookup();
  const [activeTab, setActiveTab] = useState<DetailTab>("overview");
  const [notes, setNotes] = useState(session.notes ?? "");
  const [refreshBusy, setRefreshBusy] = useState(false);
  const [reportBusy, setReportBusy] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [report, setReport] = useState<Awaited<ReturnType<typeof ideGenerateReportAction>> | null>(
    null
  );
  const {
    brief,
    source,
    synthesisLoading,
    thinkingTarget,
    thinkingActive,
    thinkingDurationMs,
    showThinkingBlock,
  } = useIdeBrief(session);

  const openContext = session.enrichment
    ? buildIdeOpenContext({
        indicatorType: session.indicatorType,
        indicatorValue: session.normalizedValue,
        enrichment: session.enrichment,
        activityClass: session.inferredActivityClass ?? "unknown",
      })
    : null;

  const vendorsQueried = session.enrichment
    ? session.enrichment.sources.filter((entry) => entry.status === "success").length
    : 0;

  async function saveNotes() {
    await ideSaveNotesAction(session.id, notes);
  }

  async function runReport() {
    setReportBusy(true);
    try {
      const result = await ideGenerateReportAction(session.id);
      setReport(result);
      setReportOpen(true);
    } finally {
      setReportBusy(false);
    }
  }

  if (!openContext) {
    return (
      <p className="text-[14px] text-[#D6D8D8]/60">
        This lookup has no enrichment data to display.
      </p>
    );
  }

  return (
    <div className="flex flex-col">
      <header>
        <div className="flex flex-col gap-6 md:flex-row md:items-start md:justify-between">
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] uppercase tracking-[0.18em] text-[#D6D8D8]/60">
                {session.indicatorType}
              </span>
              {session.inferredActivityClass && (
                <span className="text-[11px] uppercase tracking-widest text-[#D6D8D8]/55">
                  <span className="mr-1.5 text-[#D6D8D8]/30">·</span>
                  {session.inferredActivityClass.replace(/_/g, " ")}
                </span>
              )}
            </div>
            <h2 className="break-all font-mono text-[20px] font-semibold leading-tight text-[#D6D8D8] md:text-[22px]">
              {session.normalizedValue}
            </h2>
            {session.traits.length > 0 && (
              <div className="pt-1">
                <IndicatorTraitsStrip traits={session.traits} bare />
              </div>
            )}
            <p className="text-[13px] text-[#D6D8D8]/55">
              Looked up {relativeTime(session.lastViewedAt)}
              <span className="mx-1.5">·</span>
              {vendorsQueried} vendor{vendorsQueried === 1 ? "" : "s"} queried
            </p>
          </div>
          {session.verdictChip && (
            <div className="shrink-0 md:pt-1">
              <ScoreChip
                score={session.verdictChip.score}
                uncertaintyLow={session.verdictChip.uncertaintyLow}
                uncertaintyHigh={session.verdictChip.uncertaintyHigh}
                completeness={session.verdictChip.completeness}
                severity={session.verdictChip.severity}
                variant="full"
                label="Threat Score"
                className="border-0 bg-transparent p-0"
              />
            </div>
          )}
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={refreshBusy || lookup?.busy}
            onClick={() => {
              if (!lookup?.refreshSession) return;
              setRefreshBusy(true);
              void lookup
                .refreshSession(session.id, session.normalizedValue)
                .finally(() => setRefreshBusy(false));
            }}
            className="rounded-md px-3 py-1.5 text-[13px] text-[#D6D8D8]/80 hover:bg-white/[0.06] hover:text-[#D6D8D8] disabled:opacity-50"
          >
            {refreshBusy ? "Refreshing…" : "Refresh from sources"}
          </button>
          <button
            type="button"
            disabled={reportBusy}
            onClick={() => void runReport()}
            className="rounded-md px-3 py-1.5 text-[13px] text-[#D6D8D8]/80 hover:bg-white/[0.06] hover:text-[#D6D8D8]"
          >
            Export report
          </button>
        </div>
      </header>

      <nav role="tablist" className="mt-5 flex items-center gap-1 overflow-x-auto">
        {DETAIL_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[14px] transition-colors",
              activeTab === tab.id
                ? "bg-white/[0.06] text-[#D6D8D8]"
                : "text-[#D6D8D8]/60 hover:text-[#D6D8D8]"
            )}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      <div className="mt-5 space-y-6">
        {activeTab === "overview" && (
          <div className="space-y-6">
            {session.intelProfile ? (
              <div className="space-y-3">
                {showThinkingBlock && (
                  <IndicatorBriefThinkingBlock
                    targetText={thinkingTarget}
                    active={thinkingActive}
                    durationMs={thinkingDurationMs}
                    defaultExpanded={thinkingActive}
                  />
                )}
                {brief && !synthesisLoading && (
                  <IndicatorIntelBrief
                    profile={session.intelProfile}
                    agentBrief={brief}
                    briefSource={source}
                  />
                )}
              </div>
            ) : (
              <section>
                <h3 className="text-[13px] uppercase tracking-[0.14em] text-[#D6D8D8]/55">
                  Summary
                </h3>
                <p className="mt-2 text-[15px] font-medium">{openContext.headline}</p>
                <p className="mt-2 text-[14px] text-[#D6D8D8]/75">{openContext.summary}</p>
                <p className="mt-2 text-[13px] text-[#D6D8D8]/60">{openContext.verdictLine}</p>
              </section>
            )}
            <LookupCommunityRemarks session={session} />
            <section>
              <h3 className="mb-2 text-[13px] uppercase tracking-[0.14em] text-[#D6D8D8]/55">
                Your notes
              </h3>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                onBlur={() => void saveNotes()}
                rows={4}
                className="w-full rounded-lg bg-white/[0.03] px-3 py-2 text-[14px] outline-none placeholder:text-[#D6D8D8]/40 focus:bg-white/[0.05]"
                placeholder="Analyst notes for this lookup — saved to your account."
              />
            </section>
          </div>
        )}

        {activeTab === "intelligence" && (
          <section>
            <h3 className="text-[13px] uppercase tracking-[0.14em] text-[#D6D8D8]/55">
              Source resources
            </h3>
            <div className="mt-3">
              <SourceResourcesView enrichment={session.enrichment} hideUnavailableSources />
            </div>
          </section>
        )}

        {activeTab === "attack" && (
          <section>
            <h3 className="mb-3 text-[13px] uppercase tracking-[0.14em] text-[#D6D8D8]/55">
              MITRE ATT&CK
            </h3>
            <MitrePanel
              techniqueIds={session.mitreTechniqueIds}
              activityClass={session.inferredActivityClass}
              hasEnrichment={Boolean(session.enrichment)}
            />
          </section>
        )}

        {activeTab === "reports" && (
          <section>
            <h3 className="text-[13px] uppercase tracking-[0.14em] text-[#D6D8D8]/55">Reports</h3>
            <p className="mt-2 text-[14px] text-[#D6D8D8]/70">
              Generate a shareable report from this lookup&apos;s vendor findings.
            </p>
            <button
              type="button"
              disabled={reportBusy}
              onClick={() => void runReport()}
              className="mt-4 rounded-md bg-[#D6D8D8] px-4 py-2 text-[14px] font-medium text-[#0F1523] disabled:opacity-60"
            >
              Export report
            </button>
          </section>
        )}
      </div>

      {reportOpen && report && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-xl border border-white/10 bg-card p-6">
            <div className="mb-4 flex justify-end">
              <button
                type="button"
                onClick={() => setReportOpen(false)}
                className="text-[13px] text-[#D6D8D8]/70 hover:text-[#D6D8D8]"
              >
                Close
              </button>
            </div>
            <IndicatorReportPreview report={report} />
          </div>
        </div>
      )}
    </div>
  );
}
