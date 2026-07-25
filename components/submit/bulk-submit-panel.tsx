import { REF } from "@/lib/reference-iocs";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useStore } from "@/lib/store";
import { ActivityTagInput } from "@/components/profile/submit-indicator/activity-tag-input";
import {
  ComposeSelectField,
  FieldLabel,
  fieldHasBlocker,
  invalidControlClass,
  selectTriggerClass,
} from "@/components/profile/submit-indicator/submit-indicator-form-primitives";
import { TLP_OPTIONS } from "@/components/profile/submit-indicator/submit-indicator-shared";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { SubmissionDraft, User, ValidationFinding } from "@/lib/types";
import {
  parseBulkInput,
  validateBulkRows,
  type BulkSharedContext,
} from "@/lib/bulk-submit";
import {
  INDICATOR_REPORT_ACCEPT,
  parseIndicatorReport,
} from "@/lib/parse-indicator-report";
import { extractReportFileText } from "@/lib/extract-report-text";
import { buildIndicatorFromSubmission } from "@/lib/submission/build-indicator-from-draft";
import { makeBulkPasteSourceDocument, makeSourceDocument } from "@/lib/source-document";
import { putSourceDocumentBlob } from "@/lib/source-document-blob-store";
import { enqueueBulkSubmitEnrichments } from "@/lib/enrichment/client-enrichment-queue";
import { enqueueBulkSubmitEnrichmentAction } from "@/lib/enrichment/bulk-submit-enrichment-action";
import { validateSchema, validateContent } from "@/lib/validation";
import { AlertCircle, CheckCircle2, Loader2, Upload } from "lucide-react";
import { cn } from "@/lib/utils";
import type { SourceDocument } from "@/lib/types";

const DEFAULT_SHARED: BulkSharedContext = {
  sourceOfObservation: "partner_share",
  activityTags: [],
  contextOfObservation: "",
  sensitivity: "TLP:AMBER",
  corroboratingEvidence: "",
};

function sharedContextFindings(shared: BulkSharedContext): ValidationFinding[] {
  const draft: SubmissionDraft = {
    indicatorType: "ip",
    value: "203.0.113.1",
    ...shared,
  };
  return [...validateSchema(draft), ...validateContent(draft)].filter(
    (f) =>
      f.field === "activityTags" ||
      f.field === "contextOfObservation" ||
      f.field === "sourceOfObservation" ||
      f.field === "corroboratingEvidence"
  );
}

export function BulkSubmitPanel({ user }: { user: User }) {
  const router = useRouter();
  const addIndicator = useStore((s) => s.addIndicator);
  const addSourceDocument = useStore((s) => s.addSourceDocument);
  const sourceDocuments = useStore((s) => s.sourceDocuments);
  const currentTenantId = useStore((s) => s.currentTenantId);
  const [shared, setShared] = useState<BulkSharedContext>(DEFAULT_SHARED);
  const [paste, setPaste] = useState("");
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [parseMode, setParseMode] = useState<"lines" | "report">("lines");
  const [scanStatus, setScanStatus] = useState<"idle" | "scanning" | "error">("idle");
  const [scanError, setScanError] = useState<string | null>(null);
  const [submittedCount, setSubmittedCount] = useState<number | null>(null);

  const linkedDocument = useMemo(
    () =>
      shared.sourceDocumentId
        ? sourceDocuments.find((doc) => doc.id === shared.sourceDocumentId) ?? null
        : null,
    [shared.sourceDocumentId, sourceDocuments]
  );

  const parsed = useMemo(
    () => (parseMode === "report" ? parseIndicatorReport(paste) : parseBulkInput(paste)),
    [paste, parseMode]
  );
  const validated = useMemo(() => validateBulkRows(parsed, shared), [parsed, shared]);
  const sharedFindings = useMemo(() => sharedContextFindings(shared), [shared]);
  const sharedBlockers = sharedFindings.filter((f) => f.severity === "block");
  const readyCount = validated.filter((row) => row.canSubmit).length;
  const blockedCount = validated.length - readyCount;
  const canSubmit =
    readyCount > 0 &&
    !sharedBlockers.some((f) => f.field === "activityTags" || f.field === "contextOfObservation");

  async function registerUploadedReport(file: File, text: string): Promise<SourceDocument> {
    const doc = makeSourceDocument({
      filename: file.name,
      text,
      uploadedBy: user.id,
      sourceOfObservation: "external_report",
      arrivalKind: "report",
      mimeType: file.type || undefined,
      byteSize: file.size,
      tenantId: currentTenantId,
    });

    if (doc.storageRef) {
      try {
        await putSourceDocumentBlob({
          storageRef: doc.storageRef,
          tenantId: currentTenantId,
          documentId: doc.id,
          filename: doc.filename,
          mimeType: doc.mimeType,
          data: await file.arrayBuffer(),
          storedAt: doc.uploadedAt,
        });
      } catch {
        // Metadata still lands; download may be unavailable this session.
      }
    }

    addSourceDocument(doc);
    return doc;
  }

  function onSubmit() {
    const ready = validated.filter((row) => row.canSubmit);
    if (ready.length === 0 || !canSubmit) return;

    let sourceDocument =
      linkedDocument ??
      (shared.sourceDocumentId
        ? sourceDocuments.find((doc) => doc.id === shared.sourceDocumentId) ?? null
        : null);

    if (!sourceDocument) {
      sourceDocument = makeBulkPasteSourceDocument({
        uploadedBy: user.id,
        sourceOfObservation: shared.sourceOfObservation,
        text: paste,
      });
      addSourceDocument(sourceDocument);
    }

    const submittedIds: string[] = [];
    for (const row of ready) {
      const draft: SubmissionDraft = {
        indicatorType: row.indicatorType,
        value: row.value,
        ...shared,
        sourceDocumentId: sourceDocument.id,
      };
      const { indicator, evidence } = buildIndicatorFromSubmission({
        draft,
        user,
        gaps: [],
        enrichment: null,
        sourceDocument,
      });
      submittedIds.push(addIndicator(indicator, evidence));
    }

    enqueueBulkSubmitEnrichments(submittedIds);
    void enqueueBulkSubmitEnrichmentAction({
      role: user.role,
      actorId: user.id,
      tenantId: currentTenantId,
      canRead: user.canRead,
      canEdit: user.canEdit,
      canSubmitIndicators: user.canSubmitIndicators,
      indicatorIds: submittedIds,
    }).catch(() => {
      // Client queue still runs; server outbox is best-effort when persistence is on.
    });

    setSubmittedCount(ready.length);
  }

  if (submittedCount !== null) {
    return (
      <div className="mx-auto max-w-3xl">
        <div className="rounded-xl border border-emerald-400/20 bg-card p-10 text-center">
          <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-300" />
          <div className="mt-4 text-[18px] font-medium text-foreground">
            {submittedCount} indicator{submittedCount === 1 ? "" : "s"} submitted
          </div>
          <p className="mx-auto mt-2 max-w-md text-[14px] leading-relaxed text-foreground/70">
            All rows are provisional and appear in the inventory
            {linkedDocument || submittedCount ? (
              <>
                , linked as one group
                {linkedDocument ? (
                  <>
                    {" "}
                    via report{" "}
                    <span className="font-mono text-foreground/90">{linkedDocument.filename}</span>
                  </>
                ) : (
                  <> via this bulk submit</>
                )}
              </>
            ) : null}
            . Vendor enrichment starts in the background; opening an indicator jumps that one to
            the front of the line.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <Button
              className="bg-primary text-primary-foreground hover:bg-primary/90"
              onClick={() => router.push("/workbench/indicators")}
            >
              View inventory
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                setPaste("");
                setUploadedFileName(null);
                setParseMode("lines");
                setScanStatus("idle");
                setScanError(null);
                setShared(DEFAULT_SHARED);
                setSubmittedCount(null);
              }}
            >
              Submit another batch
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="rounded-xl border border-foreground/[0.08] bg-gradient-to-b from-foreground/[0.03] to-transparent p-6 md:p-8">
        <div>
          <div className="text-[13px] uppercase tracking-[0.18em] text-foreground/70">
            Shared context
          </div>
          <p className="mt-1 text-[14px] text-foreground/65">
            Applied to every row — no bare indicators. Incomplete required fields show a red{" "}
            <span className="text-red-400">*</span> and outline.
          </p>
          <p className="mt-3 rounded-md border border-dashed border-foreground/15 bg-foreground/[0.02] px-3 py-2.5 text-[13px] text-foreground/60">
            After submit, vendor enrichment runs in the background for the batch. Opening an
            indicator pauses the batch and enriches that record first.
          </p>
        </div>

        <div className="mt-5 space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <ComposeSelectField
              label="Source of observation"
              invalid={fieldHasBlocker(sharedFindings, "sourceOfObservation")}
            >
              <Select
                value={shared.sourceOfObservation}
                onValueChange={(v) =>
                  setShared({
                    ...shared,
                    sourceOfObservation: v as BulkSharedContext["sourceOfObservation"],
                  })
                }
              >
                <SelectTrigger
                  className={cn(
                    selectTriggerClass,
                    fieldHasBlocker(sharedFindings, "sourceOfObservation") && invalidControlClass
                  )}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="partner_share">Partner share / ISAC</SelectItem>
                  <SelectItem value="threat_intel_feed">Threat intel feed</SelectItem>
                  <SelectItem value="external_report">External report</SelectItem>
                  <SelectItem value="manual_research">Manual research</SelectItem>
                  <SelectItem value="siem_alert">SIEM alert</SelectItem>
                  <SelectItem value="edr_detection">EDR detection</SelectItem>
                </SelectContent>
              </Select>
            </ComposeSelectField>

            <ComposeSelectField label="TLP marking">
              <Select
                value={shared.sensitivity}
                onValueChange={(v) =>
                  setShared({ ...shared, sensitivity: v as BulkSharedContext["sensitivity"] })
                }
              >
                <SelectTrigger className={selectTriggerClass}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TLP_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      <span className="font-mono">{opt.label}</span>
                      <span className="ml-2 text-foreground/55">— {opt.hint}</span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </ComposeSelectField>
          </div>

          <ActivityTagInput
            tags={shared.activityTags}
            onChange={(activityTags) => setShared({ ...shared, activityTags })}
            invalid={fieldHasBlocker(sharedFindings, "activityTags")}
          />

          <div className="space-y-1.5">
            <FieldLabel invalid={fieldHasBlocker(sharedFindings, "contextOfObservation")}>
              Context of observation
            </FieldLabel>
            <Textarea
              rows={4}
              placeholder="Why is this batch notable? Source, campaign, or partner share details."
              value={shared.contextOfObservation}
              onChange={(e) => setShared({ ...shared, contextOfObservation: e.target.value })}
              className={cn(
                "text-[14px]",
                fieldHasBlocker(sharedFindings, "contextOfObservation") && invalidControlClass
              )}
            />
          </div>

          <div className="space-y-1.5">
            <Label className="flex items-center gap-1.5 text-[14px] font-medium text-foreground/80">
              Corroborating evidence
              <span className="text-[13px] font-normal text-foreground/55">(optional)</span>
            </Label>
            <Textarea
              rows={3}
              placeholder="Log excerpts, sandbox links, related indicator IDs, screenshots, etc."
              value={shared.corroboratingEvidence}
              onChange={(e) => setShared({ ...shared, corroboratingEvidence: e.target.value })}
              className="text-[14px]"
            />
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-foreground/[0.08] bg-gradient-to-b from-foreground/[0.03] to-transparent p-6 md:p-8 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-[13px] uppercase tracking-[0.18em] text-foreground/70">
              Indicators
            </div>
            <p className="mt-1 text-[14px] text-foreground/65">
              Paste a list, or upload a report (PDF, Word .doc/.docx, CSV, TXT, JSON, STIX,
              markdown / log / email). We scan the document text for indicators. Optional CSV
              columns: <span className="font-mono">type,value</span> or{" "}
              <span className="font-mono">value,type</span>.
            </p>
            {scanStatus === "scanning" && (
              <p className="mt-2 inline-flex items-center gap-2 text-[13px] text-foreground/70">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Scanning report for indicators…
              </p>
            )}
            {scanError && (
              <p className="mt-2 text-[13px] text-amber-800 dark:text-amber-300">{scanError}</p>
            )}
            {uploadedFileName && scanStatus !== "scanning" && (
              <p className="mt-2 text-[13px] text-foreground/70">
                Loaded <span className="font-mono text-foreground/90">{uploadedFileName}</span>
                {linkedDocument ? " · tied to source document" : ""}
                {" · scanned for IOCs"}
                {" · "}
                <button
                  type="button"
                  className="underline underline-offset-2 hover:text-foreground"
                  onClick={() => {
                    setPaste("");
                    setUploadedFileName(null);
                    setParseMode("lines");
                    setScanStatus("idle");
                    setScanError(null);
                    setShared((current) => ({
                      ...current,
                      sourceDocumentId: undefined,
                    }));
                  }}
                >
                  Clear
                </button>
              </p>
            )}
          </div>
          <label
            className={cn(
              "inline-flex cursor-pointer items-center gap-2 rounded-full border border-foreground/15 px-3 py-1.5 text-[13px] text-foreground/80 hover:border-foreground/30",
              scanStatus === "scanning" && "pointer-events-none opacity-60"
            )}
          >
            <Upload className="h-3.5 w-3.5" />
            Upload report
            <input
              type="file"
              accept={INDICATOR_REPORT_ACCEPT}
              className="hidden"
              disabled={scanStatus === "scanning"}
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (!file) return;

                void (async () => {
                  setScanStatus("scanning");
                  setScanError(null);
                  setUploadedFileName(file.name);
                  try {
                    const { text } = await extractReportFileText(file);
                    const doc = await registerUploadedReport(file, text);
                    setPaste(text);
                    setParseMode("report");
                    setScanStatus("idle");
                    setShared((current) => ({
                      ...current,
                      sourceDocumentId: doc.id,
                      sourceOfObservation:
                        current.sourceOfObservation === "partner_share"
                          ? "external_report"
                          : current.sourceOfObservation,
                      contextOfObservation:
                        current.contextOfObservation.trim().length > 0
                          ? current.contextOfObservation
                          : `Imported from report file “${file.name}” (text scanned for indicators).`,
                    }));
                  } catch (error) {
                    setPaste("");
                    setParseMode("lines");
                    setScanStatus("error");
                    setScanError(
                      error instanceof Error
                        ? error.message
                        : "Could not scan this report for indicators."
                    );
                    setShared((current) => ({
                      ...current,
                      sourceDocumentId: undefined,
                    }));
                  }
                })();
              }}
            />
          </label>
        </div>

        <Textarea
          rows={10}
          placeholder={`${REF.fin7SmishGateway}\n${REF.nobeliumPhishDomain}\n${REF.pdfLureUrl}\nsha256, ${REF.eicarSha256}`}
          value={paste}
          onChange={(e) => {
            setPaste(e.target.value);
            setUploadedFileName(null);
            setParseMode("lines");
            setShared((current) =>
              current.sourceDocumentId
                ? { ...current, sourceDocumentId: undefined }
                : current
            );
          }}
          className="font-mono text-[13px]"
        />

        {validated.length > 0 && (
          <div className="overflow-x-auto rounded-lg border border-foreground/10">
            <table className="w-full text-left text-[13px]">
              <thead className="border-b border-foreground/10 text-[11px] uppercase tracking-widest text-foreground/65">
                <tr>
                  <th className="px-3 py-2">Line</th>
                  <th className="px-3 py-2">Type</th>
                  <th className="px-3 py-2">Value</th>
                  <th className="px-3 py-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {validated.map((row) => (
                  <tr key={row.lineNumber} className="border-b border-foreground/5 last:border-0">
                    <td className="px-3 py-2 tabular-nums text-foreground/70">{row.lineNumber}</td>
                    <td className="px-3 py-2 uppercase text-foreground/80">{row.indicatorType}</td>
                    <td className="px-3 py-2 font-mono text-foreground">{row.value}</td>
                    <td className="px-3 py-2">
                      {row.canSubmit ? (
                        <span className="inline-flex items-center gap-1 text-emerald-300">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Ready
                        </span>
                      ) : (
                        <span
                          className="inline-flex items-center gap-1 text-amber-800 dark:text-amber-300"
                          title={row.findings.map((f) => f.message).join(" ")}
                        >
                          <AlertCircle className="h-3.5 w-3.5" />
                          {row.findings[0]?.message ?? "Blocked"}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex flex-col gap-3 border-t border-foreground/10 pt-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[13px] text-foreground/60">
            {validated.length === 0
              ? "Paste indicators to preview validation"
              : !canSubmit && sharedBlockers.length > 0
                ? "Complete shared context before submitting"
                : `${readyCount} ready · ${blockedCount} blocked`}
          </p>
          <Button
            className="bg-primary text-primary-foreground hover:bg-primary/90"
            disabled={!canSubmit}
            onClick={onSubmit}
          >
            Submit {readyCount > 0 ? readyCount : ""} indicator{readyCount === 1 ? "" : "s"}
          </Button>
        </div>
      </div>
    </div>
  );
}
