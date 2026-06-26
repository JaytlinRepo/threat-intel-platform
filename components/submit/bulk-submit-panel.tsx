import { REF } from "@/lib/reference-iocs";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { DEMO_ANALYST_SOURCE_ID } from "@/lib/demo-session";
import { normalizeIndicatorValue } from "@/lib/indicator-normalize";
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
import type { Evidence, Indicator, SubmissionDraft, User, ValidationFinding } from "@/lib/types";
import {
  parseBulkInput,
  validateBulkRows,
  type BulkSharedContext,
} from "@/lib/bulk-submit";
import { resolveActivityClassFromTags } from "@/lib/submission/activity-tags";
import { validateSchema } from "@/lib/validation";
import { AlertCircle, CheckCircle2, Upload } from "lucide-react";
import { cn } from "@/lib/utils";

const DEFAULT_SHARED: BulkSharedContext = {
  sourceOfObservation: "partner_share",
  activityTags: [],
  contextOfObservation: "",
  sensitivity: "TLP:AMBER",
  corroboratingEvidence: "",
};

function sharedContextFindings(shared: BulkSharedContext): ValidationFinding[] {
  return validateSchema({
    indicatorType: "ip",
    value: "203.0.113.1",
    ...shared,
  }).filter(
    (f) =>
      f.field === "activityTags" ||
      f.field === "contextOfObservation" ||
      f.field === "sourceOfObservation"
  );
}

export function BulkSubmitPanel({ user }: { user: User }) {
  const router = useRouter();
  const addIndicator = useStore((s) => s.addIndicator);
  const [shared, setShared] = useState<BulkSharedContext>(DEFAULT_SHARED);
  const [paste, setPaste] = useState("");
  const [submittedCount, setSubmittedCount] = useState<number | null>(null);

  const parsed = useMemo(() => parseBulkInput(paste), [paste]);
  const validated = useMemo(() => validateBulkRows(parsed, shared), [parsed, shared]);
  const sharedFindings = useMemo(() => sharedContextFindings(shared), [shared]);
  const sharedBlockers = sharedFindings.filter((f) => f.severity === "block");
  const readyCount = validated.filter((row) => row.canSubmit).length;
  const blockedCount = validated.length - readyCount;
  const canSubmit =
    readyCount > 0 &&
    !sharedBlockers.some((f) => f.field === "activityTags" || f.field === "contextOfObservation");

  function onSubmit() {
    const ready = validated.filter((row) => row.canSubmit);
    if (ready.length === 0 || !canSubmit) return;

    for (const row of ready) {
      const draft: SubmissionDraft = {
        indicatorType: row.indicatorType,
        value: row.value,
        ...shared,
      };
      const { indicator, evidence } = buildSubmission(draft, user);
      addIndicator(indicator, evidence);
    }

    setSubmittedCount(ready.length);
  }

  if (submittedCount !== null) {
    return (
      <div className="mx-auto max-w-3xl">
        <div className="rounded-xl border border-emerald-400/20 bg-card p-10 text-center">
          <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-300" />
          <div className="mt-4 text-[18px] font-medium text-[#D6D8D8]">
            {submittedCount} indicator{submittedCount === 1 ? "" : "s"} submitted
          </div>
          <p className="mx-auto mt-2 max-w-md text-[14px] leading-relaxed text-[#D6D8D8]/70">
            All rows are provisional and appear in the inventory. Opening an indicator enriches it
            automatically when vendor data is missing or stale.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <Button
              className="bg-[#D6D8D8] text-[#0F1523] hover:bg-white"
              onClick={() => router.push("/workbench/indicators")}
            >
              View inventory
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                setPaste("");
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
      <div className="rounded-xl border border-white/10 bg-card p-6 md:p-8">
        <div>
          <div className="text-[13px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
            Shared context
          </div>
          <p className="mt-1 text-[14px] text-[#D6D8D8]/65">
            Applied to every row — no bare indicators. Incomplete required fields show a red{" "}
            <span className="text-red-400">*</span> and outline.
          </p>
          <p className="mt-3 rounded-md border border-dashed border-white/15 bg-white/[0.02] px-3 py-2.5 text-[13px] text-[#D6D8D8]/60">
            Vendor enrichment is not run during bulk import. Rows land with your shared context
            only — opening each indicator in the inventory triggers automatic enrichment.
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
                      <span className="ml-2 text-[#D6D8D8]/55">— {opt.hint}</span>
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
            <Label className="flex items-center gap-1.5 text-[14px] font-medium text-[#D6D8D8]/80">
              Corroborating evidence
              <span className="text-[13px] font-normal text-[#D6D8D8]/55">(optional)</span>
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

      <div className="rounded-xl border border-white/10 bg-card p-6 md:p-8 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-[13px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
              Indicators
            </div>
            <p className="mt-1 text-[14px] text-[#D6D8D8]/65">
              One per line. Optional CSV: <span className="font-mono">type,value</span> or{" "}
              <span className="font-mono">value,type</span>. Types auto-detect when omitted.
            </p>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-white/15 px-3 py-1.5 text-[13px] text-[#D6D8D8]/80 hover:border-white/30">
            <Upload className="h-3.5 w-3.5" />
            Import CSV
            <input
              type="file"
              accept=".csv,.txt"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = () => setPaste(String(reader.result ?? ""));
                reader.readAsText(file);
                e.target.value = "";
              }}
            />
          </label>
        </div>

        <Textarea
          rows={10}
          placeholder={`${REF.fin7SmishGateway}\n${REF.nobeliumPhishDomain}\n${REF.pdfLureUrl}\nsha256, ${REF.eicarSha256}`}
          value={paste}
          onChange={(e) => setPaste(e.target.value)}
          className="font-mono text-[13px]"
        />

        {validated.length > 0 && (
          <div className="overflow-x-auto rounded-lg border border-white/10">
            <table className="w-full text-left text-[13px]">
              <thead className="border-b border-white/10 text-[11px] uppercase tracking-widest text-[#D6D8D8]/65">
                <tr>
                  <th className="px-3 py-2">Line</th>
                  <th className="px-3 py-2">Type</th>
                  <th className="px-3 py-2">Value</th>
                  <th className="px-3 py-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {validated.map((row) => (
                  <tr key={row.lineNumber} className="border-b border-white/5 last:border-0">
                    <td className="px-3 py-2 tabular-nums text-[#D6D8D8]/70">{row.lineNumber}</td>
                    <td className="px-3 py-2 uppercase text-[#D6D8D8]/80">{row.indicatorType}</td>
                    <td className="px-3 py-2 font-mono text-[#D6D8D8]">{row.value}</td>
                    <td className="px-3 py-2">
                      {row.canSubmit ? (
                        <span className="inline-flex items-center gap-1 text-emerald-300">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Ready
                        </span>
                      ) : (
                        <span
                          className="inline-flex items-center gap-1 text-amber-300"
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

        <div className="flex flex-col gap-3 border-t border-white/10 pt-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[13px] text-[#D6D8D8]/60">
            {validated.length === 0
              ? "Paste indicators to preview validation"
              : !canSubmit && sharedBlockers.length > 0
                ? "Complete shared context before submitting"
                : `${readyCount} ready · ${blockedCount} blocked`}
          </p>
          <Button
            className="bg-[#D6D8D8] text-[#0F1523] hover:bg-white"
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

function buildSubmission(
  draft: SubmissionDraft,
  user: User
): { indicator: Indicator; evidence: Evidence[] } {
  const id = `ind_${Math.random().toString(36).slice(2, 8)}`;
  const now = new Date().toISOString();
  const sourceId = DEMO_ANALYST_SOURCE_ID;
  const internal = ["siem_alert", "edr_detection"].includes(draft.sourceOfObservation);

  const indicator: Indicator = {
    id,
    type: draft.indicatorType,
    value: normalizeIndicatorValue(draft.indicatorType, draft.value),
    state: "provisional",
    createdAt: now,
    submittedBy: user.id,
    sensitivity: draft.sensitivity,
    activityClass: resolveActivityClassFromTags(draft.activityTags),
    tags: [...draft.activityTags, "bulk-submit"],
    threatGroupIds: [],
    campaignIds: [],
    internalObservation: internal,
    internalObservationCount: internal ? 1 : undefined,
    isMassScanner: false,
  };

  const evidence: Evidence[] = [
    {
      id: `ev_${Math.random().toString(36).slice(2, 8)}`,
      subjectId: id,
      subjectKind: "indicator",
      claimType: "human_analyst_assertion",
      claimValue: draft.contextOfObservation,
      sourceId,
      sourceConfidence: user.qualityScore ?? 0.7,
      observedAt: now,
      assertedAt: now,
      isTransitive: false,
      chainOfCustody: [{ at: now, by: user.id, action: "bulk_submitted" }],
      signal: "supporting",
    },
  ];

  if (draft.corroboratingEvidence.trim()) {
    evidence.push({
      id: `ev_${Math.random().toString(36).slice(2, 8)}`,
      subjectId: id,
      subjectKind: "indicator",
      claimType: "human_analyst_assertion",
      claimValue: `Corroborating: ${draft.corroboratingEvidence}`,
      sourceId,
      sourceConfidence: user.qualityScore ?? 0.7,
      observedAt: now,
      assertedAt: now,
      isTransitive: false,
      chainOfCustody: [{ at: now, by: user.id, action: "bulk_corroborated" }],
      signal: "supporting",
    });
  }

  return { indicator, evidence };
}
