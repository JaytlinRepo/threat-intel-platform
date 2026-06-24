"use client";
import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useStore } from "@/lib/store";
import { useCurrentUser } from "@/components/profile/use-current-user";
import { ProfilePermissionDenied } from "@/components/profile/profile-detail-shared";
import { buildIndicatorFromSubmission } from "@/lib/submission/build-indicator-from-draft";
import {
  SubmitIndicatorPhaseStrip,
  SubmitIndicatorValidationPanel,
  submitIndicatorPlaceholderForType,
  submitIndicatorWordCount,
} from "@/components/profile/submit-indicator/submit-indicator-validation";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { canSubmit } from "@/lib/rbac";
import { validateSchema, validateContent, canProceed } from "@/lib/validation";
import { detectGapsAfterEnrichment } from "@/lib/enrichment/gaps";
import { enrichIndicatorAction } from "@/lib/enrichment/actions";
import type { EnrichmentResult } from "@/lib/enrichment/types";
import { EnrichmentPanel } from "@/components/submit/enrichment-panel";
import { CoachPanel } from "@/components/coach/coach-panel";
import { BulkSubmitPanel } from "@/components/submit/bulk-submit-panel";
import type {
  GapQuestion,
  IndicatorType,
  SubmissionDraft,
  ValidationFinding,
} from "@/lib/types";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { cn } from "@/lib/utils";

type Phase = "compose" | "enriching" | "gaps" | "submitted";
type SubmitMode = "single" | "bulk";

const DEFAULT_DRAFT: SubmissionDraft = {
  indicatorType: "ip",
  value: "",
  sourceOfObservation: "siem_alert",
  contextOfObservation: "",
  activityClass: "c2",
  corroboratingEvidence: "",
  sensitivity: "TLP:AMBER",
};

const INDICATOR_TYPES: IndicatorType[] = [
  "ip",
  "domain",
  "url",
  "hash_sha256",
  "hash_md5",
  "email",
];

function isIndicatorType(value: string): value is IndicatorType {
  return INDICATOR_TYPES.includes(value as IndicatorType);
}

export default function SubmitPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const user = useCurrentUser();
  const addIndicator = useStore((s) => s.addIndicator);

  const [draft, setDraft] = useState<SubmissionDraft>(DEFAULT_DRAFT);
  const [findings, setFindings] = useState<ValidationFinding[]>([]);
  const [phase, setPhase] = useState<Phase>("compose");
  const [mode, setMode] = useState<SubmitMode>("single");
  const [gaps, setGaps] = useState<GapQuestion[]>([]);
  const [enrichment, setEnrichment] = useState<EnrichmentResult | null>(null);
  const [submittedId, setSubmittedId] = useState<string | null>(null);

  useEffect(() => {
    const type = searchParams.get("type");
    const value = searchParams.get("value")?.trim();
    if (!value || !type || !isIndicatorType(type)) return;
    setDraft((current) => ({
      ...current,
      indicatorType: type,
      value,
    }));
  }, [searchParams]);

  const allowed = user ? canSubmit(user) : false;

  const liveFindings: ValidationFinding[] = useMemo(() => {
    return [...validateSchema(draft), ...(draft.contextOfObservation.length > 0 ? validateContent(draft) : [])];
  }, [draft]);

  const effective = liveFindings.map((lf) => {
    const overridden = findings.find((f) => f.code === lf.code)?.overridden;
    return overridden ? { ...lf, overridden: true } : lf;
  });

  if (!user) {
    return (
      <div className="mx-auto max-w-3xl flex min-h-[40vh] items-center justify-center text-[14px] text-[#D6D8D8]/70">
        Loading account…
      </div>
    );
  }

  if (!allowed) {
    return (
      <div className="mx-auto max-w-3xl">
        <ProfilePermissionDenied message="You don't have permission to submit indicators. Contact your admin if you need this access." />
      </div>
    );
  }

  async function onTryValidate() {
    if (!user) return;
    setFindings(effective);
    if (!canProceed(effective)) return;
    setPhase("enriching");
    setEnrichment(null);
    const result = await enrichIndicatorAction({
      role: user.role,
      actorId: user.id,
      indicatorType: draft.indicatorType,
      indicatorValue: draft.value.trim(),
    });
    setEnrichment(result);
    setGaps(detectGapsAfterEnrichment(draft, result));
    setPhase("gaps");
  }

  function onSubmitFinal() {
    if (!user) return;
    const { indicator, evidence } = buildIndicatorFromSubmission({
      draft,
      user,
      gaps,
      enrichment,
    });
    addIndicator(indicator, evidence);
    setSubmittedId(indicator.id);
    setPhase("submitted");
  }

  function override(code: string) {
    setFindings(() => liveFindings.map((lf) => (lf.code === code ? { ...lf, overridden: true } : lf)));
  }

  if (phase === "submitted" && submittedId) {
    return (
      <div className="mx-auto max-w-xl">
        <div className="rounded-xl border border-white/10 bg-card p-10 text-center">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50">
            <CheckCircle2 className="h-6 w-6 text-emerald-600" />
          </span>
          <div className="mt-6 text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
            State · provisional
          </div>
          <div className="mt-2 font-mono text-[18px] text-[#D6D8D8]">{submittedId}</div>
          <div className="mt-7 flex justify-center gap-2">
            <Button
              className="bg-[#D6D8D8] hover:bg-white text-[#0F1523]"
              onClick={() => router.push(`/indicators/${submittedId}`)}
            >
              View indicator <ArrowRight className="h-3.5 w-3.5" />
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                setDraft(DEFAULT_DRAFT);
                setFindings([]);
                setGaps([]);
                setPhase("compose");
                setSubmittedId(null);
              }}
            >
              Submit another
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-8">
      <div className="flex gap-2">
        {(["single", "bulk"] as SubmitMode[]).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setMode(m)}
            className={cn(
              "rounded-full border px-4 py-1.5 text-[13px] font-medium capitalize transition-colors",
              mode === m
                ? "border-[#D6D8D8]/40 bg-white/[0.06] text-[#D6D8D8]"
                : "border-white/10 text-[#D6D8D8]/65 hover:border-white/25 hover:text-[#D6D8D8]"
            )}
          >
            {m === "single" ? "Single indicator" : "Bulk submit"}
          </button>
        ))}
      </div>

      {mode === "bulk" ? (
        <BulkSubmitPanel user={user} />
      ) : (
        <>
      <SubmitIndicatorPhaseStrip phase={phase} />

      <section className="grid grid-cols-1 lg:grid-cols-[1fr_380px] gap-10">
        <div className="space-y-8">
          {phase === "compose" && (
            <div className="rounded-xl border border-white/10 bg-card p-6 md:p-8">
              <div className="text-[13px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
                Compose
              </div>

              <div className="mt-5 space-y-5">
                <div className="space-y-1.5">
                  <Label className="text-[14px] font-medium text-[#D6D8D8]/80">Indicator type</Label>
                  <Select
                    value={draft.indicatorType}
                    onValueChange={(v) => setDraft({ ...draft, indicatorType: v as IndicatorType })}
                  >
                    <SelectTrigger className="h-11"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ip">IP address</SelectItem>
                      <SelectItem value="domain">Domain</SelectItem>
                      <SelectItem value="url">URL</SelectItem>
                      <SelectItem value="hash_sha256">SHA-256 hash</SelectItem>
                      <SelectItem value="hash_md5">MD5 hash</SelectItem>
                      <SelectItem value="email">Email address</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-[14px] font-medium text-[#D6D8D8]/80">Indicator value</Label>
                  <Input
                    placeholder={submitIndicatorPlaceholderForType(draft.indicatorType)}
                    value={draft.value}
                    onChange={(e) => setDraft({ ...draft, value: e.target.value })}
                    className="h-11 font-mono text-[14px]"
                  />
                </div>

                <div className="h-px bg-white/10" />

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label className="text-[14px] font-medium text-[#D6D8D8]/80">Source of observation</Label>
                    <Select
                      value={draft.sourceOfObservation}
                      onValueChange={(v) => setDraft({ ...draft, sourceOfObservation: v as SubmissionDraft["sourceOfObservation"] })}
                    >
                      <SelectTrigger className="h-11"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="siem_alert">SIEM alert</SelectItem>
                        <SelectItem value="edr_detection">EDR detection</SelectItem>
                        <SelectItem value="threat_intel_feed">Threat intel feed</SelectItem>
                        <SelectItem value="partner_share">Partner share / ISAC</SelectItem>
                        <SelectItem value="external_report">External report</SelectItem>
                        <SelectItem value="manual_research">Manual research</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-[14px] font-medium text-[#D6D8D8]/80">Suspected activity</Label>
                    <Select
                      value={draft.activityClass}
                      onValueChange={(v) => setDraft({ ...draft, activityClass: v as SubmissionDraft["activityClass"] })}
                    >
                      <SelectTrigger className="h-11"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="c2">C2 / beaconing</SelectItem>
                        <SelectItem value="scanning">Scanning</SelectItem>
                        <SelectItem value="phishing_infrastructure">Phishing infrastructure</SelectItem>
                        <SelectItem value="exploit_kit">Exploit kit</SelectItem>
                        <SelectItem value="credential_harvesting">Credential harvesting</SelectItem>
                        <SelectItem value="malware_distribution">Malware distribution</SelectItem>
                        <SelectItem value="lateral_movement">Lateral movement</SelectItem>
                        <SelectItem value="exfiltration">Exfiltration</SelectItem>
                        <SelectItem value="ddos">DDoS</SelectItem>
                        <SelectItem value="unknown">Unknown</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-[14px] font-medium text-[#D6D8D8]/80">Context of observation</Label>
                  <Textarea
                    rows={4}
                    placeholder="Briefly: where did you see this, what activity was associated with it, and what made it notable?"
                    value={draft.contextOfObservation}
                    onChange={(e) => setDraft({ ...draft, contextOfObservation: e.target.value })}
                    className="text-[14px]"
                  />
                  <div className="text-[13px] text-[#D6D8D8]/70">
                    Analytical reasoning lives here. Auto-enrichment will fill technical context separately.
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label className="flex items-center gap-1.5 text-[14px] font-medium text-[#D6D8D8]/80">
                    Corroborating evidence
                    <span className="text-[13px] font-normal text-[#D6D8D8]/65">(optional but recommended)</span>
                  </Label>
                  <Textarea
                    rows={3}
                    placeholder="Log excerpts, sandbox links, related indicator IDs, screenshots, etc."
                    value={draft.corroboratingEvidence}
                    onChange={(e) => setDraft({ ...draft, corroboratingEvidence: e.target.value })}
                    className="text-[14px]"
                  />
                </div>

                <div className="flex items-center justify-end border-t border-white/10 pt-5">
                  <Button
                    onClick={onTryValidate}
                    className="bg-[#D6D8D8] hover:bg-white text-[#0F1523]"
                  >
                    Run validation <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            </div>
          )}

          {phase === "enriching" && (
            <EnrichmentPanel draft={draft} enrichment={null} loading />
          )}

          {phase === "gaps" && (
            <div className="space-y-5">
              <EnrichmentPanel draft={draft} enrichment={enrichment} />

            <div className="rounded-xl border border-white/10 bg-card p-6 md:p-8">
              <div className="text-[13px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
                Completeness gaps · {gaps.length}
              </div>

              <ul className="mt-5 space-y-4">
                {gaps.map((g, idx) => (
                  <li
                    key={g.id}
                    className="rounded-md border border-white/10 bg-white/[0.03] p-4"
                  >
                    <div className="text-[14px] font-medium text-[#D6D8D8]">{g.question}</div>
                    {g.options ? (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {g.options.map((opt) => (
                          <button
                            key={opt}
                            type="button"
                            onClick={() =>
                              setGaps((arr) =>
                                arr.map((x, i) =>
                                  i === idx ? { ...x, answer: opt, markedUnknown: false } : x
                                )
                              )
                            }
                            className={cn(
                              "rounded-md border px-3 py-1.5 text-[12.5px] transition-colors",
                              g.answer === opt
                                ? "border-[#D6D8D8] bg-[#D6D8D8] text-[#0F1523]"
                                : "border-white/10 bg-card text-[#D6D8D8]/80 hover:border-white/15"
                            )}
                          >
                            {opt}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <Textarea
                        rows={2}
                        className="mt-3 text-[15px]"
                        placeholder="Type your answer…"
                        value={g.answer ?? ""}
                        onChange={(e) =>
                          setGaps((arr) =>
                            arr.map((x, i) =>
                              i === idx ? { ...x, answer: e.target.value, markedUnknown: false } : x
                            )
                          )
                        }
                      />
                    )}
                    <button
                      type="button"
                      className={cn(
                        "mt-3 text-[13px] underline-offset-2 hover:underline",
                        g.markedUnknown ? "text-amber-700 font-medium" : "text-[#D6D8D8]/70"
                      )}
                      onClick={() =>
                        setGaps((arr) =>
                          arr.map((x, i) =>
                            i === idx
                              ? {
                                  ...x,
                                  markedUnknown: !x.markedUnknown,
                                  answer: x.markedUnknown ? x.answer : "",
                                }
                              : x
                          )
                        )
                      }
                    >
                      {g.markedUnknown ? "Marked as known unknown — click to clear" : "I don't know"}
                    </button>
                  </li>
                ))}
              </ul>

              <div className="mt-6 flex items-center justify-between border-t border-white/10 pt-5">
                <button
                  onClick={() => setPhase("compose")}
                  className="text-[14px] text-[#D6D8D8]/70 hover:text-[#D6D8D8]"
                >
                  ← Back to compose
                </button>
                <Button
                  onClick={onSubmitFinal}
                  className="bg-[#D6D8D8] hover:bg-white text-[#0F1523]"
                >
                  Submit as provisional <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
            </div>
          )}
        </div>

        <aside className="space-y-6">
          <SubmitIndicatorValidationPanel
            findings={effective}
            onOverride={override}
            draftWordCount={submitIndicatorWordCount(draft.contextOfObservation)}
            completenessStatus={
              phase === "gaps" ? "ok" : phase === "enriching" ? "pending" : "pending"
            }
          />
          <CoachPanel draft={draft} />
        </aside>
      </section>
        </>
      )}
    </div>
  );
}
