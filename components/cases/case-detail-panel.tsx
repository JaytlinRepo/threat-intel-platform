"use client";

// Detail panel — implements §9.3 case structure. Right half of the §9.7
// two-screen rule: status transitions, summary, indicators, evidence
// timeline, notes, and actions all render inline without navigating away.

import { useMemo, useState } from "react";
import { EntityLink } from "@/components/shell/entity-overlay";
import { useStore, useSourcesMap } from "@/lib/store";
import { computeIndicatorVerdict } from "@/lib/indicator-verdict";
import { verdictChipProps } from "@/lib/scoring";
import { ScoreChip } from "@/components/design-system";
import { getTemplate } from "@/lib/case-templates";
import { Badge } from "@/components/ui/badge";
import { cn, relativeTime } from "@/lib/utils";
import type { Case, CaseStatus } from "@/lib/types";
import { CaseReportDraft } from "@/components/cases/case-report-draft";
import { ACTIVE_STATUSES } from "@/components/cases/cases-list-panel";
import {
  ResolutionButton,
  SectionLabel,
  SeverityChip,
  StatusBadge,
  TIMELINE_ICONS,
  renderWithMentions,
} from "@/components/cases/case-status-chips";
import { CheckCircle2, Clock, FileText, Send, Shield, X } from "lucide-react";
import { AddToAnalystButton } from "@/components/analyst/add-to-analyst-button";

export function CaseDetailPanel({ c, onClose }: { c: Case; onClose: () => void }) {
  const indicators = useStore((s) => s.indicators);
  const evidence = useStore((s) => s.evidence);
  const sources = useSourcesMap();
  const users = useStore((s) => s.users);
  const irs = useStore((s) => s.intelligenceRequirements);
  const currentUserId = useStore((s) => s.currentUserId);

  const updateCase = useStore((s) => s.updateCase);
  const appendAudit = useStore((s) => s.appendAudit);

  const caseIndicators = useMemo(
    () => indicators.filter((i) => c.indicatorIds.includes(i.id)),
    [indicators, c.indicatorIds]
  );

  const template = c.templateKind ? getTemplate(c.templateKind) : undefined;

  const [noteDraft, setNoteDraft] = useState("");

  function changeStatus(next: CaseStatus, note?: string) {
    const patch: Partial<Case> = { status: next };
    if (next.startsWith("resolved_")) {
      patch.closedAt = new Date().toISOString();
      patch.resolutionNote = note;
    }
    updateCase(c.id, patch);
    appendAudit({
      actorId: currentUserId,
      actorKind: "user",
      action: "case.state_change",
      resourceKind: "case",
      resourceId: c.id,
      justification: note,
    });
  }

  function addNote() {
    if (!noteDraft.trim()) return;
    const mentions = Array.from(noteDraft.matchAll(/@(\w+)/g)).map((m) => `u_${m[1]}`);
    const note = {
      id: `n_${Math.random().toString(36).slice(2, 8)}`,
      at: new Date().toISOString(),
      authorId: currentUserId,
      body: noteDraft.trim(),
      mentions,
    };
    updateCase(c.id, { notes: [...(c.notes ?? []), note] });
    appendAudit({
      actorId: currentUserId,
      actorKind: "user",
      action: "case.note_added",
      resourceKind: "case",
      resourceId: c.id,
    });
    setNoteDraft("");
  }

  return (
    <aside className="space-y-4 min-w-0">
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="text-[12px] uppercase tracking-[0.18em] text-foreground/70">Case</span>
            <span className="font-mono text-[12px] text-foreground/65">{c.id}</span>
          </div>
          <h2 className="mt-1 text-[20px] font-medium tracking-tight text-foreground">{c.title}</h2>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[14px] text-foreground/70">
            <StatusBadge status={c.status} />
            <SeverityChip sev={c.severity} />
            <span>· {users.find((u) => u.id === c.assignedTo)?.fullName}</span>
            <span>· {relativeTime(c.createdAt)}</span>
          </div>
          <div className="mt-2">
            <AddToAnalystButton entityKind="case" entityId={c.id} label={c.title} />
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="rounded-md p-1 text-foreground/65 hover:bg-foreground/[0.06] hover:text-foreground"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Status transition toolbar */}
      {ACTIVE_STATUSES.has(c.status) && (
        <div className="rounded-xl border border-foreground/[0.08] bg-gradient-to-b from-foreground/[0.03] to-transparent p-3">
          <SectionLabel>Resolve</SectionLabel>
          <div className="mt-2 flex flex-wrap gap-2">
            <ResolutionButton
              label="True positive"
              tone="emerald"
              onClick={() => changeStatus("resolved_true_positive", "Confirmed real adversary activity.")}
            />
            <ResolutionButton
              label="False positive"
              tone="muted"
              onClick={() => changeStatus("resolved_false_positive", "No real threat existed.")}
            />
            <ResolutionButton
              label="Benign true"
              tone="muted"
              onClick={() => changeStatus("resolved_benign_true", "Real activity but not malicious in context.")}
            />
            <ResolutionButton
              label="Scope changed"
              tone="muted"
              onClick={() => changeStatus("resolved_scope_changed", "Case rescoped; successor opened.")}
            />
            <ResolutionButton
              label={c.status === "suspended" ? "Resume" : "Suspend"}
              tone="muted"
              onClick={() => changeStatus(c.status === "suspended" ? "open" : "suspended")}
            />
          </div>
        </div>
      )}

      {/* Summary */}
      <div className="rounded-xl border border-foreground/[0.08] bg-gradient-to-b from-foreground/[0.03] to-transparent p-5">
        <SectionLabel>Summary</SectionLabel>
        <p className="mt-2 text-[15px] leading-relaxed text-foreground/80">{c.summary}</p>
        {c.resolutionNote && (
          <div className="mt-3 rounded-md border border-emerald-400/20 bg-emerald-400/[0.04] p-3">
            <div className="flex items-center gap-1.5 text-[12px] uppercase tracking-widest text-emerald-300">
              <CheckCircle2 className="h-3 w-3" />
              Resolution
            </div>
            <p className="mt-1 text-[14px] text-foreground/80">{c.resolutionNote}</p>
          </div>
        )}
        {c.intelligenceRequirementIds.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1">
            {c.intelligenceRequirementIds.map((id) => {
              const ir = irs.find((x) => x.id === id);
              return ir ? (
                <Badge key={id} variant="outline" className="text-[12px]">
                  {ir.pir}
                </Badge>
              ) : null;
            })}
          </div>
        )}
      </div>

      <CaseReportDraft c={c} caseIndicators={caseIndicators} />

      {/* Template hints */}
      {template && (
        <div className="rounded-xl border border-foreground/[0.06] bg-foreground/[0.02] p-5">
          <SectionLabel>Template · {template.name}</SectionLabel>
          <p className="mt-1 text-[13px] text-foreground/70">{template.tagline}</p>
          <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <div className="text-[11px] uppercase tracking-widest text-foreground/65">
                Analytical questions
              </div>
              <ul className="mt-1.5 space-y-1 text-[13px] text-foreground/75">
                {template.analyticalQuestions.map((q) => (
                  <li key={q} className="flex items-start gap-1.5">
                    <span className="mt-0.5 text-foreground/65">·</span>
                    <span>{q}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <div className="text-[11px] uppercase tracking-widest text-foreground/65">
                Typical actions
              </div>
              <ul className="mt-1.5 space-y-1 text-[13px] text-foreground/75">
                {template.typicalActions.map((a) => (
                  <li key={a} className="flex items-start gap-1.5">
                    <span className="mt-0.5 text-foreground/65">·</span>
                    <span>{a}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
          {template.attackTechniques.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1">
              {template.attackTechniques.map((t) => (
                <span
                  key={t}
                  className="rounded border border-foreground/10 bg-foreground/[0.02] px-1.5 py-0.5 font-mono text-[12px] text-foreground/70"
                >
                  {t}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Indicators */}
      <div className="rounded-xl border border-foreground/[0.08] bg-gradient-to-b from-foreground/[0.03] to-transparent p-5">
        <SectionLabel>Indicators · {caseIndicators.length}</SectionLabel>
        <ul className="mt-3 space-y-2">
          {caseIndicators.map((i) => {
            const ev = evidence.filter((e) => e.subjectId === i.id);
            const v = computeIndicatorVerdict(i, ev, sources);
            return (
              <li key={i.id}>
                <EntityLink
                  kind="indicator"
                  id={i.id}
                  className="flex items-center justify-between gap-3 rounded-md border border-foreground/10 bg-card px-3 py-2 hover:bg-foreground/[0.04]"
                >
                  <div className="min-w-0">
                    <div className="font-mono text-[14px] text-foreground truncate">{i.value}</div>
                    <div className="text-[12px] text-foreground/70 capitalize">
                      {i.activityClass.replace(/_/g, " ")}
                    </div>
                  </div>
                  <ScoreChip {...verdictChipProps(v)} variant="compact" />
                </EntityLink>
              </li>
            );
          })}
        </ul>
      </div>

      {/* Actions taken */}
      {c.actions && c.actions.length > 0 && (
        <div className="rounded-xl border border-foreground/[0.08] bg-gradient-to-b from-foreground/[0.03] to-transparent p-5">
          <SectionLabel>Actions taken · {c.actions.length}</SectionLabel>
          <ul className="mt-3 space-y-2">
            {c.actions.map((a) => {
              const actor = users.find((u) => u.id === a.actorId);
              return (
                <li
                  key={a.id}
                  className="flex items-start gap-3 rounded-md border border-foreground/10 bg-foreground/[0.02] p-2.5"
                >
                  <Shield className="mt-0.5 h-3.5 w-3.5 shrink-0 text-foreground/70" />
                  <div className="min-w-0 flex-1">
                    <div className="text-[14px] text-foreground">{a.description}</div>
                    {a.outcome && (
                      <div className="mt-0.5 text-[13px] text-emerald-300/80">{a.outcome}</div>
                    )}
                    <div className="mt-1 text-[12px] text-foreground/70">
                      {actor?.fullName ?? a.actorId} · {relativeTime(a.at)} ·{" "}
                      <span className="font-mono">{a.kind.replace(/_/g, " ")}</span>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {/* Analyst notes */}
      <div className="rounded-xl border border-foreground/[0.08] bg-gradient-to-b from-foreground/[0.03] to-transparent p-5">
        <div className="flex items-center justify-between">
          <SectionLabel>Notes · {(c.notes ?? []).length}</SectionLabel>
        </div>
        <ul className="mt-3 space-y-2">
          {(c.notes ?? []).map((n) => {
            const author = users.find((u) => u.id === n.authorId);
            return (
              <li
                key={n.id}
                className="rounded-md border border-foreground/10 bg-foreground/[0.02] p-3"
              >
                <div className="flex items-center justify-between gap-2 text-[12px] text-foreground/70">
                  <span className="font-medium text-foreground/80">
                    {author?.fullName ?? n.authorId}
                  </span>
                  <span>{relativeTime(n.at)}</span>
                </div>
                <p className="mt-1 text-[14px] text-foreground/85">
                  {renderWithMentions(n.body, users)}
                </p>
              </li>
            );
          })}
          {(c.notes ?? []).length === 0 && (
            <li className="rounded-md border border-dashed border-foreground/10 p-3 text-center text-[13px] text-foreground/70">
              No notes yet.
            </li>
          )}
        </ul>
        <div className="mt-3 flex items-end gap-2">
          <textarea
            value={noteDraft}
            onChange={(e) => setNoteDraft(e.target.value)}
            placeholder="Add a note · use @username to mention"
            rows={2}
            className="flex-1 rounded-md border border-foreground/10 bg-foreground/[0.05] dark:bg-black/30 px-2.5 py-1.5 text-[14px] text-foreground placeholder:text-foreground/60 focus:border-foreground/30 focus:outline-none"
          />
          <button
            onClick={addNote}
            disabled={!noteDraft.trim()}
            className="inline-flex items-center gap-1.5 rounded-md border border-foreground/30 bg-foreground/[0.03] px-3 py-2 text-[14px] text-foreground hover:border-foreground/60 disabled:opacity-40"
          >
            <Send className="h-3 w-3" />
            Post
          </button>
        </div>
      </div>

      {/* Timeline */}
      {c.timeline && c.timeline.length > 0 && (
        <div className="rounded-xl border border-foreground/[0.08] bg-gradient-to-b from-foreground/[0.03] to-transparent p-5">
          <SectionLabel>Evidence timeline</SectionLabel>
          <ol className="mt-3 space-y-2 border-l border-foreground/10 pl-4">
            {[...c.timeline]
              .sort((a, b) => (a.at < b.at ? -1 : 1))
              .map((t) => {
                const Icon = TIMELINE_ICONS[t.kind] ?? Clock;
                const actor = t.actorId ? users.find((u) => u.id === t.actorId) : undefined;
                return (
                  <li key={t.id} className="relative text-[14px]">
                    <Icon className="absolute -left-[22px] top-0.5 h-3 w-3 text-foreground/70" />
                    <div className="text-foreground/85">{t.summary}</div>
                    <div className="text-[12px] text-foreground/70">
                      {actor?.fullName ?? "system"} · {relativeTime(t.at)}
                    </div>
                  </li>
                );
              })}
          </ol>
        </div>
      )}
    </aside>
  );
}
