"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useStore } from "@/lib/store";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { can } from "@/lib/rbac";
import {
  validateSchema,
  validateContent,
  detectGaps,
  canProceed,
} from "@/lib/validation";
import type {
  Evidence,
  GapQuestion,
  Indicator,
  IndicatorType,
  SubmissionDraft,
  ValidationFinding,
} from "@/lib/types";
import { AlertCircle, AlertTriangle, CheckCircle2, Info, Lock, Sparkles, ShieldCheck, Zap } from "lucide-react";
import { cn } from "@/lib/utils";

type Phase = "compose" | "validate" | "gaps" | "submitted";

const DEFAULT_DRAFT: SubmissionDraft = {
  indicatorType: "ip",
  value: "",
  sourceOfObservation: "siem_alert",
  contextOfObservation: "",
  activityClass: "c2",
  corroboratingEvidence: "",
  sensitivity: "TLP:AMBER",
};

export default function SubmitPage() {
  const router = useRouter();
  const user = useStore((s) => s.users.find((u) => u.id === s.currentUserId)!);
  const addIndicator = useStore((s) => s.addIndicator);

  const [draft, setDraft] = useState<SubmissionDraft>(DEFAULT_DRAFT);
  const [findings, setFindings] = useState<ValidationFinding[]>([]);
  const [phase, setPhase] = useState<Phase>("compose");
  const [gaps, setGaps] = useState<GapQuestion[]>([]);
  const [submittedId, setSubmittedId] = useState<string | null>(null);

  const allowed = can(user.role, "indicator.submit");

  // Auto-validate live (Layer 1 always, Layer 2 only after threshold of content).
  const liveFindings: ValidationFinding[] = useMemo(() => {
    return [...validateSchema(draft), ...(draft.contextOfObservation.length > 0 ? validateContent(draft) : [])];
  }, [draft]);

  // Effective findings = liveFindings merged with override state from `findings`.
  const effective = liveFindings.map((lf) => {
    const overridden = findings.find((f) => f.code === lf.code)?.overridden;
    return overridden ? { ...lf, overridden: true } : lf;
  });

  if (!allowed) {
    return (
      <Card>
        <CardContent className="py-10 text-center text-sm">
          Your role <span className="font-semibold">{user.role}</span> cannot submit indicators. Default new users are
          Viewer; submission requires Analyst or above (§7).
        </CardContent>
      </Card>
    );
  }

  function onTryValidate() {
    setFindings(effective);
    if (!canProceed(effective)) return;
    // Move to gaps phase
    setGaps(detectGaps(draft));
    setPhase("gaps");
  }

  function onSubmitFinal() {
    const id = `ind_${Math.random().toString(36).slice(2, 8)}`;
    const indicator: Indicator = {
      id,
      type: draft.indicatorType,
      value: draft.value.trim(),
      state: "provisional",
      createdAt: new Date().toISOString(),
      submittedBy: user.id,
      sensitivity: draft.sensitivity,
      activityClass: draft.activityClass,
      tags: [],
      threatGroupIds: [],
      campaignIds: [],
      internalObservation: ["siem_alert", "edr_detection"].includes(draft.sourceOfObservation),
      internalObservationCount: ["siem_alert", "edr_detection"].includes(draft.sourceOfObservation) ? 1 : undefined,
      isMassScanner: false,
    };
    // Build the analyst-assertion evidence record from the submission.
    const now = new Date().toISOString();
    const human: Evidence = {
      id: `ev_${Math.random().toString(36).slice(2, 8)}`,
      subjectId: id,
      subjectKind: "indicator",
      claimType: "human_analyst_assertion",
      claimValue: draft.contextOfObservation,
      sourceId: user.id === "u_priya" ? "src_analyst_priya" : "src_analyst_dani",
      sourceConfidence: user.qualityScore ?? 0.7,
      observedAt: now,
      assertedAt: now,
      isTransitive: false,
      chainOfCustody: [{ at: now, by: user.id, action: "submitted" }],
      signal: "supporting",
    };
    const evidenceList: Evidence[] = [human];

    // For each answered gap, append a synthetic evidence record.
    for (const g of gaps) {
      if (g.answer && !g.markedUnknown) {
        evidenceList.push({
          id: `ev_${Math.random().toString(36).slice(2, 8)}`,
          subjectId: id,
          subjectKind: "indicator",
          claimType:
            g.field === "malware_family"
              ? "malware_association"
              : g.field === "campaign"
              ? "campaign_association"
              : g.field === "victimology"
              ? "victimology"
              : "human_analyst_assertion",
          claimValue: g.answer,
          sourceId: user.id === "u_priya" ? "src_analyst_priya" : "src_analyst_dani",
          sourceConfidence: (user.qualityScore ?? 0.7) * 0.9,
          observedAt: now,
          assertedAt: now,
          isTransitive: false,
          chainOfCustody: [{ at: now, by: user.id, action: "gap_answer" }],
          signal: "supporting",
        });
      }
    }
    if (draft.corroboratingEvidence) {
      evidenceList.push({
        id: `ev_${Math.random().toString(36).slice(2, 8)}`,
        subjectId: id,
        subjectKind: "indicator",
        claimType: "human_analyst_assertion",
        claimValue: `Corroborating: ${draft.corroboratingEvidence}`,
        sourceId: user.id === "u_priya" ? "src_analyst_priya" : "src_analyst_dani",
        sourceConfidence: user.qualityScore ?? 0.7,
        observedAt: now,
        assertedAt: now,
        isTransitive: false,
        chainOfCustody: [{ at: now, by: user.id, action: "corroborated" }],
        signal: "supporting",
      });
    }

    addIndicator(indicator, evidenceList);
    setSubmittedId(id);
    setPhase("submitted");
  }

  function override(code: string) {
    setFindings((prev) => {
      const next = liveFindings.map((lf) => (lf.code === code ? { ...lf, overridden: true } : lf));
      return next;
    });
  }

  if (phase === "submitted" && submittedId) {
    return (
      <div className="max-w-2xl space-y-4">
        <Card>
          <CardContent className="pt-6 space-y-3 text-center">
            <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-400" />
            <h2 className="text-xl font-semibold">Submitted as provisional</h2>
            <p className="text-sm text-muted-foreground">
              Your indicator entered the queue at <span className="mono">{submittedId}</span>. Promotion to published
              requires peer review by a Senior Analyst or above (§5.2).
            </p>
            <div className="flex justify-center gap-2 pt-2">
              <Button onClick={() => router.push(`/indicators/${submittedId}`)}>View indicator</Button>
              <Button variant="outline" onClick={() => { setDraft(DEFAULT_DRAFT); setFindings([]); setGaps([]); setPhase("compose"); setSubmittedId(null); }}>
                Submit another
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-6">
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Submit indicator</h1>
          <p className="text-sm text-muted-foreground">
            Four fields. Auto-enrichment runs in parallel. Gaps that remain become specific follow-up questions, not a wall of fields (§6.3).
          </p>
        </div>

        {phase === "compose" || phase === "validate" ? (
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-primary" />
                Submission
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label>Indicator type</Label>
                  <Select value={draft.indicatorType} onValueChange={(v) => setDraft({ ...draft, indicatorType: v as IndicatorType })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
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
                  <Label>Sensitivity (TLP)</Label>
                  <Select value={draft.sensitivity} onValueChange={(v) => setDraft({ ...draft, sensitivity: v as SubmissionDraft["sensitivity"] })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="TLP:CLEAR">TLP:CLEAR</SelectItem>
                      <SelectItem value="TLP:GREEN">TLP:GREEN</SelectItem>
                      <SelectItem value="TLP:AMBER">TLP:AMBER</SelectItem>
                      <SelectItem value="TLP:AMBER+STRICT">TLP:AMBER+STRICT</SelectItem>
                      <SelectItem value="TLP:RED">TLP:RED</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>Indicator value</Label>
                <Input
                  placeholder={placeholderForType(draft.indicatorType)}
                  value={draft.value}
                  onChange={(e) => setDraft({ ...draft, value: e.target.value })}
                  className="mono"
                />
              </div>

              <Separator />

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label>Source of observation</Label>
                  <Select value={draft.sourceOfObservation} onValueChange={(v) => setDraft({ ...draft, sourceOfObservation: v as SubmissionDraft["sourceOfObservation"] })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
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
                  <Label>Suspected activity</Label>
                  <Select value={draft.activityClass} onValueChange={(v) => setDraft({ ...draft, activityClass: v as SubmissionDraft["activityClass"] })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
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
                <Label>Context of observation</Label>
                <Textarea
                  rows={4}
                  placeholder="Briefly: where did you see this, what activity was associated with it, and what made it notable?"
                  value={draft.contextOfObservation}
                  onChange={(e) => setDraft({ ...draft, contextOfObservation: e.target.value })}
                />
                <div className="text-[10px] text-muted-foreground">
                  Analytical reasoning lives here. Auto-enrichment will fill technical context separately.
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="flex items-center gap-1">
                  Corroborating evidence
                  <span className="text-[10px] text-muted-foreground">(optional but recommended)</span>
                </Label>
                <Textarea
                  rows={3}
                  placeholder="Log excerpts, sandbox links, related indicator IDs, screenshots, etc."
                  value={draft.corroboratingEvidence}
                  onChange={(e) => setDraft({ ...draft, corroboratingEvidence: e.target.value })}
                />
              </div>

              <div className="flex items-center justify-between pt-2">
                <div className="text-[11px] text-muted-foreground inline-flex items-center gap-1">
                  <Zap className="h-3 w-3" />
                  Auto-enrichment runs in parallel while you type — passive DNS, WHOIS, ASN, reputation, scan data, internal telemetry check.
                </div>
                <Button onClick={onTryValidate}>
                  Run validation
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : null}

        {phase === "gaps" && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-primary" />
                Completeness gaps — {gaps.length} targeted question{gaps.length === 1 ? "" : "s"}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-5">
              <p className="text-xs text-muted-foreground">
                Auto-enrichment ran. We couldn't fill these from automated sources. Answer what you know — mark the rest unknown. "Unknown" is recorded as a known unknown, which is itself useful signal (§6.2 Layer 3).
              </p>
              <ul className="space-y-4">
                {gaps.map((g, idx) => (
                  <li key={g.id} className="rounded border p-3 bg-card/40">
                    <div className="text-sm font-medium">{g.question}</div>
                    {g.options ? (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {g.options.map((opt) => (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => setGaps((arr) => arr.map((x, i) => (i === idx ? { ...x, answer: opt, markedUnknown: false } : x)))}
                            className={cn(
                              "rounded-md border px-2.5 py-1 text-xs",
                              g.answer === opt ? "bg-primary text-primary-foreground border-primary" : "hover:bg-accent"
                            )}
                          >
                            {opt}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <Textarea
                        rows={2}
                        className="mt-2"
                        placeholder="Type your answer…"
                        value={g.answer ?? ""}
                        onChange={(e) => setGaps((arr) => arr.map((x, i) => (i === idx ? { ...x, answer: e.target.value, markedUnknown: false } : x)))}
                      />
                    )}
                    <button
                      type="button"
                      className={cn(
                        "mt-2 text-[11px] underline-offset-2 hover:underline",
                        g.markedUnknown ? "text-amber-300" : "text-muted-foreground"
                      )}
                      onClick={() => setGaps((arr) => arr.map((x, i) => (i === idx ? { ...x, markedUnknown: !x.markedUnknown, answer: x.markedUnknown ? x.answer : "" } : x)))}
                    >
                      {g.markedUnknown ? "Marked as known unknown — click to clear" : "I don't know"}
                    </button>
                  </li>
                ))}
              </ul>
              <div className="flex items-center justify-between pt-2">
                <button onClick={() => setPhase("compose")} className="text-xs text-muted-foreground hover:text-foreground">← Back to compose</button>
                <Button onClick={onSubmitFinal}>
                  Submit as provisional
                </Button>
              </div>
            </CardContent>
          </Card>
        )}
      </div>

      <div className="space-y-4">
        <ValidationPanel findings={effective} onOverride={override} draftWordCount={wordCount(draft.contextOfObservation)} />

        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Lock className="h-4 w-4 text-emerald-400" />
              What we won't do
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-[11px] text-muted-foreground">
            <p><strong className="text-foreground">No bare indicators.</strong> Submission requires analytical context regardless of role (§2.1).</p>
            <p><strong className="text-foreground">No API submit path.</strong> The API is read-only for indicators. Programmatic dumping is structurally impossible (§7.4).</p>
            <p><strong className="text-foreground">No LLM-written narratives.</strong> The LLM only evaluates whether your narrative answers the structural question — it never fills it in (§6.7).</p>
            <p><strong className="text-foreground">No silent rewrites.</strong> Analyst input is preserved verbatim.</p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function ValidationPanel({
  findings,
  onOverride,
  draftWordCount,
}: {
  findings: ValidationFinding[];
  onOverride: (code: string) => void;
  draftWordCount: number;
}) {
  const blockers = findings.filter((f) => f.severity === "block" && !f.overridden);
  const warnings = findings.filter((f) => f.severity === "warn");
  const infos = findings.filter((f) => f.severity === "info");

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          {blockers.length === 0 ? <CheckCircle2 className="h-4 w-4 text-emerald-400" /> : <AlertCircle className="h-4 w-4 text-red-400" />}
          Validation
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-xs">
        <div className="grid grid-cols-3 gap-2 text-center">
          <Layer level={1} title="Schema" status={blockers.length === 0 ? "ok" : "fail"} />
          <Layer level={2} title="Content" status={warnings.length === 0 ? "ok" : warnings.every((w) => w.overridden) ? "overridden" : "warn"} />
          <Layer level={3} title="Completeness" status="pending" />
        </div>

        {findings.length === 0 && (
          <p className="text-muted-foreground">No findings yet. Start filling in the form.</p>
        )}

        {blockers.length > 0 && (
          <div>
            <div className="mb-1 inline-flex items-center gap-1 text-red-300">
              <AlertCircle className="h-3 w-3" /> Blocking ({blockers.length})
            </div>
            <ul className="space-y-1">
              {blockers.map((f) => (
                <li key={f.code} className="rounded border border-red-500/30 bg-red-500/10 p-2 text-red-200">
                  <div className="text-[10px] uppercase tracking-widest opacity-70">{f.code}</div>
                  <div>{f.message}</div>
                </li>
              ))}
            </ul>
          </div>
        )}

        {warnings.length > 0 && (
          <div>
            <div className="mb-1 inline-flex items-center gap-1 text-amber-300">
              <AlertTriangle className="h-3 w-3" /> Warnings ({warnings.length})
            </div>
            <ul className="space-y-1">
              {warnings.map((f) => (
                <li key={f.code} className={cn("rounded border p-2", f.overridden ? "border-emerald-400/20 bg-emerald-400/5 opacity-70" : "border-amber-400/30 bg-amber-400/10 text-amber-200")}>
                  <div className="text-[10px] uppercase tracking-widest opacity-70">{f.code}</div>
                  <div>{f.message}</div>
                  {f.overridable && !f.overridden && (
                    <button onClick={() => onOverride(f.code)} className="mt-1 text-[10px] underline-offset-2 hover:underline">
                      Override (logged to audit)
                    </button>
                  )}
                  {f.overridden && <div className="text-[10px] text-emerald-300">Overridden — pattern visible to CTI Lead.</div>}
                </li>
              ))}
            </ul>
          </div>
        )}

        {infos.length > 0 && (
          <div>
            <div className="mb-1 inline-flex items-center gap-1 text-muted-foreground">
              <Info className="h-3 w-3" /> Info ({infos.length})
            </div>
            <ul className="space-y-1">
              {infos.map((f) => (
                <li key={f.code} className="rounded border bg-card/60 p-2 text-muted-foreground">
                  <div className="text-[10px] uppercase tracking-widest opacity-70">{f.code}</div>
                  <div>{f.message}</div>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="text-[10px] text-muted-foreground pt-1">
          Words in context: <span className="tabular-nums text-foreground">{draftWordCount}</span>
        </div>
      </CardContent>
    </Card>
  );
}

function Layer({ level, title, status }: { level: number; title: string; status: "ok" | "warn" | "fail" | "overridden" | "pending" }) {
  const cls = {
    ok: "border-emerald-400/30 bg-emerald-400/10 text-emerald-300",
    warn: "border-amber-400/30 bg-amber-400/10 text-amber-200",
    fail: "border-red-500/30 bg-red-500/10 text-red-200",
    overridden: "border-emerald-400/20 bg-card text-muted-foreground",
    pending: "border-border bg-card text-muted-foreground",
  }[status];
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <div className={cn("rounded-md border p-2", cls)}>
          <div className="text-[9px] uppercase tracking-widest opacity-70">L{level}</div>
          <div className="text-xs font-medium">{title}</div>
          <div className="text-[10px] capitalize opacity-70">{status === "pending" ? "—" : status}</div>
        </div>
      </TooltipTrigger>
      <TooltipContent>
        {level === 1 && "Schema validation at the boundary — type, format, required fields, controlled vocabulary."}
        {level === 2 && "Content quality — placeholder & entropy checks, copy-paste detection, LLM-as-coach."}
        {level === 3 && "Completeness gap detection — runs after auto-enrichment; asks targeted questions only."}
      </TooltipContent>
    </Tooltip>
  );
}

function placeholderForType(t: IndicatorType): string {
  return {
    ip: "203.0.113.42",
    domain: "msft-onedrive-share.com",
    url: "https://example.com/path",
    hash_sha256: "64 hex characters",
    hash_md5: "32 hex characters",
    email: "actor@example.com",
  }[t];
}

function wordCount(s: string): number {
  return s.trim() === "" ? 0 : s.trim().split(/\s+/).length;
}
