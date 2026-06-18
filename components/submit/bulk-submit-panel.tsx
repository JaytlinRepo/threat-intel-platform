import { REF } from "@/lib/reference-iocs";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { DEMO_ANALYST_SOURCE_ID } from "@/lib/demo-session";
import { useStore } from "@/lib/store";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { Evidence, Indicator, SubmissionDraft, User } from "@/lib/types";
import {
  parseBulkInput,
  validateBulkRows,
  type BulkSharedContext,
} from "@/lib/bulk-submit";
import { AlertCircle, CheckCircle2, Upload } from "lucide-react";
import { cn } from "@/lib/utils";

const DEFAULT_SHARED: BulkSharedContext = {
  sourceOfObservation: "partner_share",
  activityClass: "unknown",
  contextOfObservation: "",
  sensitivity: "TLP:AMBER",
  corroboratingEvidence: "",
};

export function BulkSubmitPanel({ user }: { user: User }) {
  const router = useRouter();
  const addIndicator = useStore((s) => s.addIndicator);
  const [shared, setShared] = useState<BulkSharedContext>(DEFAULT_SHARED);
  const [paste, setPaste] = useState("");
  const [submittedCount, setSubmittedCount] = useState<number | null>(null);

  const parsed = useMemo(() => parseBulkInput(paste), [paste]);
  const validated = useMemo(() => validateBulkRows(parsed, shared), [parsed, shared]);
  const readyCount = validated.filter((row) => row.canSubmit).length;
  const blockedCount = validated.length - readyCount;

  function onSubmit() {
    const ready = validated.filter((row) => row.canSubmit);
    if (ready.length === 0) return;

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
      <div className="rounded-xl border border-white/10 bg-card p-10 text-center">
        <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-400" />
        <div className="mt-4 text-[18px] font-medium text-[#D6D8D8]">
          {submittedCount} indicator{submittedCount === 1 ? "" : "s"} submitted
        </div>
        <p className="mt-2 text-[14px] text-[#D6D8D8]/70">
          All rows are provisional and appear in the inventory. Refresh vendor sources per indicator
          from the detail panel when you need enrichment.
        </p>
        <div className="mt-6 flex justify-center gap-2">
          <Button
            className="bg-[#D6D8D8] hover:bg-white text-[#0F1523]"
            onClick={() => router.push("/workbench/indicators")}
          >
            View inventory
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              setPaste("");
              setSubmittedCount(null);
            }}
          >
            Submit another batch
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-white/10 bg-card p-6 md:p-8 space-y-5">
        <div>
          <div className="text-[13px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
            Shared context
          </div>
          <p className="mt-1 text-[14px] text-[#D6D8D8]/70">
            Applied to every row — no bare indicators. One analytical narrative covers the batch.
          </p>
          <p className="mt-2 rounded-md border border-dashed border-white/15 bg-white/[0.02] px-3 py-2 text-[13px] text-[#D6D8D8]/60">
            Vendor enrichment is not run during bulk import — submit rows land as provisional with
            your shared context only. Open each indicator in the inventory and use{" "}
            <span className="text-[#D6D8D8]/80">Source resources → Refresh from sources</span> to
            pull GreyNoise, VirusTotal, and other configured feeds.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label className="text-[14px] text-[#D6D8D8]/80">Source of observation</Label>
            <Select
              value={shared.sourceOfObservation}
              onValueChange={(v) =>
                setShared({ ...shared, sourceOfObservation: v as BulkSharedContext["sourceOfObservation"] })
              }
            >
              <SelectTrigger className="h-11"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="partner_share">Partner share / ISAC</SelectItem>
                <SelectItem value="threat_intel_feed">Threat intel feed</SelectItem>
                <SelectItem value="external_report">External report</SelectItem>
                <SelectItem value="manual_research">Manual research</SelectItem>
                <SelectItem value="siem_alert">SIEM alert</SelectItem>
                <SelectItem value="edr_detection">EDR detection</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label className="text-[14px] text-[#D6D8D8]/80">Suspected activity</Label>
            <Select
              value={shared.activityClass}
              onValueChange={(v) =>
                setShared({ ...shared, activityClass: v as BulkSharedContext["activityClass"] })
              }
            >
              <SelectTrigger className="h-11"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="unknown">Unknown</SelectItem>
                <SelectItem value="c2">C2 / beaconing</SelectItem>
                <SelectItem value="malware_distribution">Malware distribution</SelectItem>
                <SelectItem value="phishing_infrastructure">Phishing infrastructure</SelectItem>
                <SelectItem value="scanning">Scanning</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="space-y-1.5">
          <Label className="text-[14px] text-[#D6D8D8]/80">Context of observation</Label>
          <Textarea
            rows={3}
            placeholder="Why is this batch notable? Source, campaign, or partner share details."
            value={shared.contextOfObservation}
            onChange={(e) => setShared({ ...shared, contextOfObservation: e.target.value })}
            className="text-[14px]"
          />
        </div>
      </div>

      <div className="rounded-xl border border-white/10 bg-card p-6 md:p-8 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-[13px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
              Indicators
            </div>
            <p className="mt-1 text-[14px] text-[#D6D8D8]/70">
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
          placeholder={`${REF.fin7SmishGateway}\n${REF.nobeliumPhishDomain}\n${REF.pdfLureUrl}\nsha256, ${REF.icedIdLoaderSha256}`}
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

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <div className="text-[13px] text-[#D6D8D8]/70">
            {validated.length === 0
              ? "Paste indicators to preview validation"
              : `${readyCount} ready · ${blockedCount} blocked`}
          </div>
          <Button
            className={cn("bg-[#D6D8D8] hover:bg-white text-[#0F1523]")}
            disabled={readyCount === 0 || !shared.contextOfObservation.trim()}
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
    value: draft.value.trim(),
    state: "provisional",
    createdAt: now,
    submittedBy: user.id,
    sensitivity: draft.sensitivity,
    activityClass: draft.activityClass,
    tags: ["bulk-submit"],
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
