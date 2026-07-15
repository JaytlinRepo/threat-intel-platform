"use client";

import { useMemo, useState } from "react";
import { FileDown, FileJson } from "lucide-react";
import { buildStixBundle, stixBundleFilename } from "@/lib/report/stix-bundle";
import { buildNavigatorLayer, navigatorLayerFilename } from "@/lib/report/attack-navigator";
import { CopyValueButton } from "@/components/ui/copy-value-button";
import { SourceResourcesView } from "@/components/enrichment/source-resources-view";
import { SourceAgreementBar } from "@/components/verdict/source-agreement-bar";
import { MitrePanel } from "@/components/ide/mitre-panel";
import { LookupRelatedIndicators } from "@/components/ide/lookup-related-indicators";
import { LookupShareButton } from "@/components/ide/lookup-share-button";
import { ScoreChip } from "@/components/design-system";
import { IndicatorTraitsStrip } from "@/components/indicators/indicator-traits-strip";
import { IndicatorTagsList } from "@/components/indicators/indicator-curation-fields";
import { IndicatorIntelBrief } from "@/components/indicators/indicator-intel-brief";
import { ThinkingNarration } from "@/components/ui/thinking-narration";
import { IndicatorReportButton } from "@/components/indicators/indicator-report-button";
import { IndicatorReportPreview } from "@/components/indicators/indicator-report-preview";
import { TLP_OPTIONS } from "@/components/profile/submit-indicator/submit-indicator-shared";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { LookupCommunityRemarks } from "@/components/ide/lookup-community-remarks";
import { LookupEnrichmentRefresh } from "@/components/ide/lookup-enrichment-refresh";
import { LookupInstantAssessment } from "@/components/ide/lookup-instant-assessment";
import { useIdeLookup } from "@/components/ide/ide-lookup-context";
import { useIdeBrief } from "@/components/ide/use-ide-brief";
import { ideGenerateReportAction, ideSaveNotesAction } from "@/lib/ide/actions";
import { buildIdeOpenContext } from "@/lib/ide/open-context";
import type { LookupSessionWithVerdict } from "@/lib/ide/lookup-repository";
import { buildLookupSourceAgreement } from "@/lib/ide/verdict";
import { downloadFile } from "@/lib/export";
import {
  indicatorReportDoc,
  indicatorReportFilename,
  withReportSensitivity,
} from "@/lib/indicator-report";
import { downloadIndicatorReportPdf } from "@/lib/report-pdf";
import type { Sensitivity } from "@/lib/types";
import { cn } from "@/lib/utils";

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
  const [reportBusy, setReportBusy] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);
  const [report, setReport] = useState<Awaited<ReturnType<typeof ideGenerateReportAction>> | null>(
    null
  );
  const [reportSensitivity, setReportSensitivity] = useState<Sensitivity>("TLP:AMBER");
  const [notesStatus, setNotesStatus] = useState<"saved" | "error" | null>(null);
  const {
    brief,
    synthesisLoading,
    thinkingLines,
    thinkingActive,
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

  const sourceAgreement = useMemo(() => buildLookupSourceAgreement(session), [session]);

  async function saveNotes() {
    try {
      await ideSaveNotesAction(session.id, notes);
      setNotesStatus("saved");
    } catch {
      setNotesStatus("error");
    }
  }

  async function runReport(sensitivity: Sensitivity) {
    if (lookup?.reportExhausted) {
      setReportError("Daily report limit reached — resets tomorrow (UTC), or upgrade to continue.");
      return;
    }
    setReportBusy(true);
    setReportError(null);
    setReportSensitivity(sensitivity);
    try {
      const result = await ideGenerateReportAction(session.id, sensitivity);
      setReport(result);
      setReportOpen(true);
      await lookup?.refreshUsage();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Couldn't generate the report. Please try again.";
      setReportError(message);
      await lookup?.refreshUsage();
    } finally {
      setReportBusy(false);
    }
  }

  const displayReport = useMemo(
    () => (report ? withReportSensitivity(report, reportSensitivity) : null),
    [report, reportSensitivity]
  );

  if (!openContext) {
    return (
      <p className="text-[14px] text-foreground/60">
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
              <span className="text-[11px] uppercase tracking-[0.18em] text-foreground/60">
                {session.indicatorType}
              </span>
              {session.inferredActivityClass && (
                <span className="text-[11px] uppercase tracking-widest text-foreground/55">
                  <span className="mr-1.5 text-foreground/30">·</span>
                  {session.inferredActivityClass.replace(/_/g, " ")}
                </span>
              )}
            </div>
            <div className="flex items-start gap-2">
              <h2 className="min-w-0 break-all font-mono text-[20px] font-semibold leading-tight text-foreground md:text-[22px]">
                {session.normalizedValue}
              </h2>
              <CopyValueButton
                value={session.normalizedValue}
                label="Copy indicator"
                className="mt-0.5"
              />
            </div>
            {(session.traits.length > 0 || session.tags.length > 0) && (
              <div className="mt-3 space-y-3 border-t border-white/[0.06] pt-3">
                {session.traits.length > 0 && (
                  <IndicatorTraitsStrip traits={session.traits} bare />
                )}
                {session.tags.length > 0 && (
                  <div>
                    <div className="mb-1.5 text-[10px] uppercase tracking-widest text-foreground/50">
                      Tags
                    </div>
                    <IndicatorTagsList tags={session.tags} />
                  </div>
                )}
              </div>
            )}
          </div>
          {session.verdictChip && (
            <div className="shrink-0 md:pt-1">
              <ScoreChip
                score={session.verdictChip.score}
                uncertaintyLow={session.verdictChip.uncertaintyLow}
                uncertaintyHigh={session.verdictChip.uncertaintyHigh}
                completeness={session.verdictChip.completeness}
                confidence={session.verdictChip.confidence}
                severity={session.verdictChip.severity}
                variant="full"
                label="Threat Score"
                className="border-0 bg-transparent p-0"
              />
            </div>
          )}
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
              "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[14px] transition-colors duration-150",
              activeTab === tab.id
                ? "bg-foreground/[0.06] text-foreground"
                : "text-foreground/60 hover:text-foreground"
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
              <div className="space-y-4">
                {!brief || synthesisLoading ? (
                  <LookupInstantAssessment profile={session.intelProfile} />
                ) : (
                  <IndicatorIntelBrief
                    profile={session.intelProfile}
                    agentBrief={brief}
                  />
                )}
                {showThinkingBlock && synthesisLoading && (
                  <ThinkingNarration lines={thinkingLines} active={thinkingActive} />
                )}
              </div>
            ) : (
              <section>
                <h3 className="text-[13px] uppercase tracking-[0.14em] text-foreground/55">
                  Summary
                </h3>
                <p className="mt-2 text-[15px] font-medium">{openContext.headline}</p>
                <p className="mt-2 text-[14px] text-foreground/75">{openContext.summary}</p>
                <p className="mt-2 text-[13px] text-foreground/60">{openContext.verdictLine}</p>
              </section>
            )}
            {sourceAgreement && sourceAgreement.total > 0 && (
              <section>
                <h3 className="mb-3 text-[13px] uppercase tracking-[0.14em] text-foreground/55">
                  Source agreement
                </h3>
                <SourceAgreementBar agreement={sourceAgreement} />
              </section>
            )}
            <LookupCommunityRemarks session={session} />
            <section>
              <h3 className="mb-2 text-[13px] uppercase tracking-[0.14em] text-foreground/55">
                Your notes
              </h3>
              <textarea
                value={notes}
                onChange={(e) => {
                  setNotes(e.target.value);
                  if (notesStatus) setNotesStatus(null);
                }}
                onBlur={() => void saveNotes()}
                rows={4}
                className="w-full rounded-lg bg-foreground/[0.03] px-3 py-2 text-[14px] outline-none placeholder:text-foreground/40 focus:bg-foreground/[0.05]"
                placeholder="Analyst notes for this lookup — saved to your account."
              />
              {notesStatus === "saved" && (
                <p className="mt-1.5 text-[12px] text-foreground/55">Saved.</p>
              )}
              {notesStatus === "error" && (
                <p className="mt-1.5 text-[12px] text-red-200/80">
                  Couldn&apos;t save your notes. Try again.
                </p>
              )}
            </section>
          </div>
        )}

        {activeTab === "intelligence" && (
          <section className="space-y-5">
            {sourceAgreement && sourceAgreement.total > 0 && (
              <div>
                <h3 className="text-[13px] uppercase tracking-[0.14em] text-foreground/55">
                  Source agreement
                </h3>
                <div className="mt-3">
                  <SourceAgreementBar agreement={sourceAgreement} />
                </div>
              </div>
            )}
            {session.enrichment && (
              <LookupRelatedIndicators enrichment={session.enrichment} />
            )}
            <div>
              <h3 className="text-[13px] uppercase tracking-[0.14em] text-foreground/55">
                Source resources
              </h3>
              <div className="mt-3 space-y-4">
                <LookupEnrichmentRefresh
                  sessionId={session.id}
                  lastManualEnrichmentAt={session.lastManualEnrichmentAt}
                />
                <SourceResourcesView enrichment={session.enrichment} />
              </div>
            </div>
          </section>
        )}

        {activeTab === "attack" && (
          <section>
            <h3 className="mb-3 text-[13px] uppercase tracking-[0.14em] text-foreground/55">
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
            <h3 className="text-[13px] uppercase tracking-[0.14em] text-foreground/55">Reports</h3>
            <p className="mt-2 text-[14px] text-foreground/70">
              Generate a shareable report from this lookup&apos;s vendor findings.
            </p>
            <div className="mt-4">
              <IndicatorReportButton
                defaultSensitivity={reportSensitivity}
                disabled={reportBusy || Boolean(lookup?.reportExhausted)}
                onGenerate={(sensitivity) => void runReport(sensitivity)}
              />
              {reportBusy && (
                <p className="mt-2 text-[13px] text-foreground/55">Generating…</p>
              )}
            </div>
            {reportError && (
              <p className="mt-2 text-[13px] text-red-200/80">{reportError}</p>
            )}
          </section>
        )}
      </div>

      {reportOpen && displayReport && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-foreground/10 bg-[#1a1c1e] shadow-2xl">
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-foreground/10 px-4 py-3">
              <Select
                value={reportSensitivity}
                onValueChange={(value) => setReportSensitivity(value as Sensitivity)}
              >
                <SelectTrigger
                  className="h-8 w-[10.5rem] border-foreground/15 bg-foreground/[0.03] text-[12px] font-mono"
                  aria-label="Report TLP marking"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TLP_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      <span className="font-mono">{opt.label}</span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => downloadIndicatorReportPdf(displayReport)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-foreground/15 px-3 py-1.5 text-[13px] text-foreground/85 hover:bg-foreground/[0.06] hover:text-foreground"
                >
                  <FileDown className="h-3.5 w-3.5" />
                  PDF
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadFile(
                      indicatorReportFilename(displayReport, "doc"),
                      indicatorReportDoc(displayReport),
                      "application/msword"
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-md border border-foreground/15 px-3 py-1.5 text-[13px] text-foreground/85 hover:bg-foreground/[0.06] hover:text-foreground"
                >
                  <FileDown className="h-3.5 w-3.5" />
                  Word (.doc)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadFile(
                      stixBundleFilename(displayReport),
                      JSON.stringify(buildStixBundle(displayReport), null, 2),
                      "application/json"
                    )
                  }
                  title="Download a STIX 2.1 bundle (machine-readable IOCs)"
                  className="inline-flex items-center gap-1.5 rounded-md border border-foreground/15 px-3 py-1.5 text-[13px] text-foreground/85 hover:bg-foreground/[0.06] hover:text-foreground"
                >
                  <FileJson className="h-3.5 w-3.5" />
                  STIX
                </button>
                {(displayReport.mitreTechniques?.length ?? 0) > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      downloadFile(
                        navigatorLayerFilename(displayReport),
                        JSON.stringify(buildNavigatorLayer(displayReport), null, 2),
                        "application/json"
                      )
                    }
                    title="Download a MITRE ATT&CK Navigator layer"
                    className="inline-flex items-center gap-1.5 rounded-md border border-foreground/15 px-3 py-1.5 text-[13px] text-foreground/85 hover:bg-foreground/[0.06] hover:text-foreground"
                  >
                    <FileJson className="h-3.5 w-3.5" />
                    ATT&amp;CK
                  </button>
                )}
                <LookupShareButton sessionId={session.id} sensitivity={reportSensitivity} />
                <button
                  type="button"
                  onClick={() => setReportOpen(false)}
                  className="text-[13px] text-foreground/70 hover:text-foreground"
                >
                  Close
                </button>
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto bg-transparent">
              <div className="mx-auto w-full max-w-5xl">
                <IndicatorReportPreview report={displayReport} />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
