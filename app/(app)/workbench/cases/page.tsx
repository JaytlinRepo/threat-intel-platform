"use client";

// Cases (§9) — the analytical workspace.
//
// Layout: list on the left, detail panel on the right. Detail panel renders the
// case structure from §9.3 top-to-bottom — header, summary, indicators, evidence
// timeline, notes, actions, related entities. New cases pick from §9.8 templates.
//
// Two screens visible at once is the §9.7 "two-screen rule" — the analyst doesn't
// navigate away to read evidence or write notes; both happen inline. Indicator
// detail opens in its own panel-reveal (see the indicators tab).

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { EntityLink } from "@/components/shell/entity-overlay";
import { useWorkbenchListQuery } from "@/components/workbench/workbench-query-context";
import { filterCases } from "@/lib/workbench-entity-search";
import { useEntitySearchInterpretation } from "@/lib/use-entity-search-interpretation";
import { useStore, useSourcesMap } from "@/lib/store";
import { computeVerdict, verdictChipProps } from "@/lib/scoring";
import { ScoreChip } from "@/components/design-system";
import { CASE_TEMPLATES, getTemplate } from "@/lib/case-templates";
import { Badge } from "@/components/ui/badge";
import { cn, relativeTime } from "@/lib/utils";
import type { Case, CaseStatus, CaseTemplateKind } from "@/lib/types";
import {
  CheckCircle2,
  ChevronRight,
  Clock,
  FileText,
  Plus,
  Send,
  Shield,
  Sparkles,
  Workflow,
  X,
  Briefcase,
} from "lucide-react";
import { TooltipInfo } from "@/components/ui/tooltip-info";
import { EmptyState } from "@/components/onboarding/empty-state";
import { CaseReportDraft } from "@/components/cases/case-report-draft";

// Active vs resolved bucket — for sectioning the list
const ACTIVE_STATUSES = new Set<CaseStatus>(["open", "in_progress", "suspended"]);

export default function WorkbenchCasesTab() {
  const cases = useStore((s) => s.cases);
  const users = useStore((s) => s.users);
  const router = useRouter();
  const params = useSearchParams();
  const selectedId = params.get("selected") ?? undefined;
  const selected = cases.find((c) => c.id === selectedId);

  const indicators = useStore((s) => s.indicators);
  const listQuery = useWorkbenchListQuery();
  const { query: parsedQuery } = useEntitySearchInterpretation(listQuery, "/workbench/cases");
  const [showNew, setShowNew] = useState(false);

  const filtered = useMemo(
    () => filterCases(cases, parsedQuery, indicators),
    [cases, parsedQuery, indicators]
  );

  const grouped = useMemo(
    () => ({
      active: filtered.filter((c) => ACTIVE_STATUSES.has(c.status)),
      resolved: filtered.filter((c) => !ACTIVE_STATUSES.has(c.status)),
    }),
    [filtered]
  );

  function select(id: string | undefined) {
    const sp = new URLSearchParams(params.toString());
    if (id) sp.set("selected", id);
    else sp.delete("selected");
    router.replace(`/workbench/cases${sp.toString() ? `?${sp.toString()}` : ""}`, {
      scroll: false,
    });
  }

  return (
    <div className={cn("grid gap-6", selected ? "grid-cols-1 xl:grid-cols-[400px_1fr]" : "grid-cols-1")}>
      <section className="space-y-4 min-w-0">
        <header className="space-y-1.5 max-w-2xl">
          <div className="flex items-center gap-2">
            <h2 className="text-[20px] font-medium text-[#D6D8D8]">Investigations in progress</h2>
            <TooltipInfo>
              A case groups multiple indicators into a single investigation — e.g.{" "}
              <span className="italic">
                &ldquo;Phishing campaign against finance team · 14 indicators.&rdquo;
              </span>{" "}
              Open one when an incident needs structured notes, evidence timeline, and a
              resolution. Indicators on their own don&apos;t need a case.
            </TooltipInfo>
          </div>
          <p className="text-[13px] text-[#D6D8D8]/70">
            Multiple indicators, one investigation.
            {listQuery && (
              <span className="text-[#D6D8D8]/65">
                {" "}
                · <span className="font-mono tabular-nums text-[#D6D8D8]">{filtered.length}</span>{" "}
                matching &ldquo;{listQuery}&rdquo;
              </span>
            )}
          </p>
        </header>

        <div className="flex items-center justify-end">
          <button
            onClick={() => setShowNew((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D8D8]/30 px-3 py-2 text-[14px] text-[#D6D8D8] hover:border-[#D6D8D8]/60"
          >
            <Plus className="h-3.5 w-3.5" />
            New case
          </button>
        </div>

        {showNew && <NewCaseTemplateGrid onClose={() => setShowNew(false)} onCreate={(id) => { setShowNew(false); select(id); }} />}

        {cases.length === 0 ? (
          <EmptyState
            icon={Briefcase}
            title="No cases yet"
            description="Cases group indicators into investigations. Create one when you need structured notes and a resolution path — often after your first feed sync surfaces priorities."
            action={{ label: "New case", href: "/workbench/cases" }}
            className="mt-2"
          />
        ) : (
        <>
        {/* Active */}
        <div>
          <SectionLabel>Active · {grouped.active.length}</SectionLabel>
          <ul className="mt-2 space-y-2">
            {grouped.active.map((c) => (
              <CaseRow
                key={c.id}
                c={c}
                selected={selectedId === c.id}
                onSelect={() => select(selectedId === c.id ? undefined : c.id)}
                users={users}
              />
            ))}
            {grouped.active.length === 0 && (
              <li className="rounded-xl border border-dashed border-white/15 p-6 text-center text-[14px] text-[#D6D8D8]/70">
                No active cases.
              </li>
            )}
          </ul>
        </div>

        {/* Resolved */}
        {grouped.resolved.length > 0 && (
          <div>
            <SectionLabel>Resolved · {grouped.resolved.length}</SectionLabel>
            <ul className="mt-2 space-y-2">
              {grouped.resolved.map((c) => (
                <CaseRow
                  key={c.id}
                  c={c}
                  selected={selectedId === c.id}
                  onSelect={() => select(selectedId === c.id ? undefined : c.id)}
                  users={users}
                />
              ))}
            </ul>
          </div>
        )}
        </>
        )}
      </section>

      {selected && <CaseDetailPanel c={selected} onClose={() => select(undefined)} />}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// List row

function CaseRow({
  c,
  selected,
  onSelect,
  users,
}: {
  c: Case;
  selected: boolean;
  onSelect: () => void;
  users: ReturnType<typeof useStore.getState>["users"];
}) {
  const owner = users.find((u) => u.id === c.assignedTo);
  return (
    <li>
      <button
        type="button"
        onClick={onSelect}
        className={cn(
          "w-full text-left rounded-xl border bg-card p-4 transition-colors",
          selected
            ? "border-[#D6D8D8] ring-1 ring-[#D6D8D8]/10"
            : "border-white/10 hover:border-white/15 hover:bg-white/[0.03]"
        )}
      >
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-[15px] font-medium text-[#D6D8D8]">{c.title}</h3>
          <StatusBadge status={c.status} />
        </div>
        <p className="mt-1 text-[14px] text-[#D6D8D8]/70 line-clamp-2">{c.summary}</p>
        <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-[#D6D8D8]/70">
          <SeverityChip sev={c.severity} />
          <span className="text-[#D6D8D8]/55">·</span>
          <span>{owner?.fullName ?? c.assignedTo}</span>
          <span className="text-[#D6D8D8]/55">·</span>
          <span>
            {c.indicatorIds.length} ind{c.indicatorIds.length === 1 ? "" : "s"}
          </span>
          <span className="text-[#D6D8D8]/55">·</span>
          <span>{relativeTime(c.createdAt)}</span>
        </div>
      </button>
    </li>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="text-[11px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">{children}</div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Status + severity chips

function StatusBadge({ status }: { status: CaseStatus }) {
  const map: Record<CaseStatus, { cls: string; label: string }> = {
    open: { cls: "border-sky-400/30 bg-sky-400/10 text-sky-300", label: "Open" },
    in_progress: { cls: "border-sky-400/30 bg-sky-400/10 text-sky-300", label: "In progress" },
    suspended: {
      cls: "border-amber-400/30 bg-amber-400/10 text-amber-300",
      label: "Suspended",
    },
    resolved_true_positive: {
      cls: "border-emerald-400/30 bg-emerald-400/10 text-emerald-300",
      label: "Resolved · TP",
    },
    resolved_false_positive: {
      cls: "border-white/15 bg-white/[0.04] text-[#D6D8D8]/70",
      label: "Resolved · FP",
    },
    resolved_benign_true: {
      cls: "border-white/15 bg-white/[0.04] text-[#D6D8D8]/70",
      label: "Resolved · benign-true",
    },
    resolved_scope_changed: {
      cls: "border-white/15 bg-white/[0.04] text-[#D6D8D8]/70",
      label: "Resolved · rescoped",
    },
    closed_confirmed: {
      cls: "border-emerald-400/30 bg-emerald-400/10 text-emerald-300",
      label: "Resolved · TP",
    },
    closed_false_positive: {
      cls: "border-white/15 bg-white/[0.04] text-[#D6D8D8]/70",
      label: "Resolved · FP",
    },
    closed_no_action: {
      cls: "border-white/15 bg-white/[0.04] text-[#D6D8D8]/70",
      label: "Resolved · benign",
    },
    cold: { cls: "border-white/10 bg-transparent text-[#D6D8D8]/65", label: "Cold" },
  };
  const m = map[status];
  return (
    <span
      className={cn(
        "shrink-0 inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] uppercase tracking-widest",
        m.cls
      )}
    >
      {m.label}
    </span>
  );
}

function SeverityChip({ sev }: { sev: Case["severity"] }) {
  const map: Record<Case["severity"], { cls: string; label: string }> = {
    routine: { cls: "text-[#D6D8D8]/70", label: "routine" },
    elevated: { cls: "text-amber-300", label: "elevated" },
    critical: { cls: "text-red-300", label: "critical" },
  };
  const m = map[sev];
  return (
    <span className={cn("font-mono uppercase tracking-widest", m.cls)}>· {m.label}</span>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Detail panel — implements §9.3 case structure

function CaseDetailPanel({ c, onClose }: { c: Case; onClose: () => void }) {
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
            <span className="text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">Case</span>
            <span className="font-mono text-[12px] text-[#D6D8D8]/65">{c.id}</span>
          </div>
          <h2 className="mt-1 text-[20px] font-medium tracking-tight text-[#D6D8D8]">{c.title}</h2>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[14px] text-[#D6D8D8]/70">
            <StatusBadge status={c.status} />
            <SeverityChip sev={c.severity} />
            <span>· {users.find((u) => u.id === c.assignedTo)?.fullName}</span>
            <span>· {relativeTime(c.createdAt)}</span>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="rounded-md p-1 text-[#D6D8D8]/65 hover:bg-white/[0.06] hover:text-[#D6D8D8]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Status transition toolbar */}
      {ACTIVE_STATUSES.has(c.status) && (
        <div className="rounded-xl border border-white/10 bg-card p-3">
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
      <div className="rounded-xl border border-white/10 bg-card p-5">
        <SectionLabel>Summary</SectionLabel>
        <p className="mt-2 text-[15px] leading-relaxed text-[#D6D8D8]/80">{c.summary}</p>
        {c.resolutionNote && (
          <div className="mt-3 rounded-md border border-emerald-400/20 bg-emerald-400/[0.04] p-3">
            <div className="flex items-center gap-1.5 text-[12px] uppercase tracking-widest text-emerald-300">
              <CheckCircle2 className="h-3 w-3" />
              Resolution
            </div>
            <p className="mt-1 text-[14px] text-[#D6D8D8]/80">{c.resolutionNote}</p>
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
        <div className="rounded-xl border border-white/5 bg-card/40 p-5">
          <div className="flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5 text-[#D6D8D8]/70" />
            <SectionLabel>Template · {template.name}</SectionLabel>
          </div>
          <p className="mt-1 text-[13px] text-[#D6D8D8]/70">{template.tagline}</p>
          <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <div className="text-[11px] uppercase tracking-widest text-[#D6D8D8]/65">
                Analytical questions
              </div>
              <ul className="mt-1.5 space-y-1 text-[13px] text-[#D6D8D8]/75">
                {template.analyticalQuestions.map((q) => (
                  <li key={q} className="flex items-start gap-1.5">
                    <span className="mt-0.5 text-[#D6D8D8]/65">·</span>
                    <span>{q}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <div className="text-[11px] uppercase tracking-widest text-[#D6D8D8]/65">
                Typical actions
              </div>
              <ul className="mt-1.5 space-y-1 text-[13px] text-[#D6D8D8]/75">
                {template.typicalActions.map((a) => (
                  <li key={a} className="flex items-start gap-1.5">
                    <span className="mt-0.5 text-[#D6D8D8]/65">·</span>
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
                  className="rounded border border-white/10 bg-white/[0.02] px-1.5 py-0.5 font-mono text-[12px] text-[#D6D8D8]/70"
                >
                  {t}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Indicators */}
      <div className="rounded-xl border border-white/10 bg-card p-5">
        <SectionLabel>Indicators · {caseIndicators.length}</SectionLabel>
        <ul className="mt-3 space-y-2">
          {caseIndicators.map((i) => {
            const ev = evidence.filter((e) => e.subjectId === i.id);
            const v = computeVerdict(i, ev, sources);
            return (
              <li key={i.id}>
                <EntityLink
                  kind="indicator"
                  id={i.id}
                  className="flex items-center justify-between gap-3 rounded-md border border-white/10 bg-card px-3 py-2 hover:bg-white/[0.04]"
                >
                  <div className="min-w-0">
                    <div className="font-mono text-[14px] text-[#D6D8D8] truncate">{i.value}</div>
                    <div className="text-[12px] text-[#D6D8D8]/70 capitalize">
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
        <div className="rounded-xl border border-white/10 bg-card p-5">
          <SectionLabel>Actions taken · {c.actions.length}</SectionLabel>
          <ul className="mt-3 space-y-2">
            {c.actions.map((a) => {
              const actor = users.find((u) => u.id === a.actorId);
              return (
                <li
                  key={a.id}
                  className="flex items-start gap-3 rounded-md border border-white/10 bg-white/[0.02] p-2.5"
                >
                  <Shield className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#D6D8D8]/70" />
                  <div className="min-w-0 flex-1">
                    <div className="text-[14px] text-[#D6D8D8]">{a.description}</div>
                    {a.outcome && (
                      <div className="mt-0.5 text-[13px] text-emerald-300/80">{a.outcome}</div>
                    )}
                    <div className="mt-1 text-[12px] text-[#D6D8D8]/70">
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
      <div className="rounded-xl border border-white/10 bg-card p-5">
        <div className="flex items-center justify-between">
          <SectionLabel>Notes · {(c.notes ?? []).length}</SectionLabel>
        </div>
        <ul className="mt-3 space-y-2">
          {(c.notes ?? []).map((n) => {
            const author = users.find((u) => u.id === n.authorId);
            return (
              <li
                key={n.id}
                className="rounded-md border border-white/10 bg-white/[0.02] p-3"
              >
                <div className="flex items-center justify-between gap-2 text-[12px] text-[#D6D8D8]/70">
                  <span className="font-medium text-[#D6D8D8]/80">
                    {author?.fullName ?? n.authorId}
                  </span>
                  <span>{relativeTime(n.at)}</span>
                </div>
                <p className="mt-1 text-[14px] text-[#D6D8D8]/85">
                  {renderWithMentions(n.body, users)}
                </p>
              </li>
            );
          })}
          {(c.notes ?? []).length === 0 && (
            <li className="rounded-md border border-dashed border-white/10 p-3 text-center text-[13px] text-[#D6D8D8]/70">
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
            className="flex-1 rounded-md border border-white/10 bg-black/30 px-2.5 py-1.5 text-[14px] text-[#D6D8D8] placeholder:text-[#D6D8D8]/55 focus:border-white/30 focus:outline-none"
          />
          <button
            onClick={addNote}
            disabled={!noteDraft.trim()}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D8D8]/30 bg-white/[0.03] px-3 py-2 text-[14px] text-[#D6D8D8] hover:border-[#D6D8D8]/60 disabled:opacity-40"
          >
            <Send className="h-3 w-3" />
            Post
          </button>
        </div>
      </div>

      {/* Timeline */}
      {c.timeline && c.timeline.length > 0 && (
        <div className="rounded-xl border border-white/10 bg-card p-5">
          <SectionLabel>Evidence timeline</SectionLabel>
          <ol className="mt-3 space-y-2 border-l border-white/10 pl-4">
            {[...c.timeline]
              .sort((a, b) => (a.at < b.at ? -1 : 1))
              .map((t) => {
                const Icon = TIMELINE_ICONS[t.kind] ?? Clock;
                const actor = t.actorId ? users.find((u) => u.id === t.actorId) : undefined;
                return (
                  <li key={t.id} className="relative text-[14px]">
                    <Icon className="absolute -left-[22px] top-0.5 h-3 w-3 text-[#D6D8D8]/70" />
                    <div className="text-[#D6D8D8]/85">{t.summary}</div>
                    <div className="text-[12px] text-[#D6D8D8]/70">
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

const TIMELINE_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  case_created: Plus,
  case_state_change: ChevronRight,
  indicator_added: Workflow,
  evidence_added: FileText,
  note_added: FileText,
  action_taken: Shield,
  disposition_received: CheckCircle2,
  handoff: ChevronRight,
};

function renderWithMentions(body: string, users: ReturnType<typeof useStore.getState>["users"]) {
  // Render @mentions as bold spans linking the mentioned user (resolves "@username" → user.username/displayName)
  const parts = body.split(/(@\w+)/g);
  return parts.map((p, i) => {
    if (!p.startsWith("@")) return p;
    const handle = p.slice(1);
    const u = users.find((u) => u.id === `u_${handle}` || u.fullName?.toLowerCase().includes(handle.toLowerCase()));
    return (
      <span key={i} className="rounded bg-white/[0.06] px-1 font-medium text-[#D6D8D8]">
        @{u?.fullName ?? handle}
      </span>
    );
  });
}

function ResolutionButton({
  label,
  tone,
  onClick,
}: {
  label: string;
  tone: "emerald" | "muted";
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "inline-flex items-center rounded-full border px-3 py-1 text-[13px]",
        tone === "emerald"
          ? "border-emerald-400/30 bg-emerald-400/5 text-emerald-300 hover:bg-emerald-400/10"
          : "border-white/15 bg-white/[0.03] text-[#D6D8D8] hover:bg-white/[0.06]"
      )}
    >
      {label}
    </button>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Template picker — §9.8 + §9.4 manual-creation path

function NewCaseTemplateGrid({
  onClose,
  onCreate,
}: {
  onClose: () => void;
  onCreate: (id: string) => void;
}) {
  const currentUserId = useStore((s) => s.currentUserId);
  const cases = useStore((s) => s.cases);
  // We don't have a true addCase mutation yet; instead, fake the creation by
  // appending an audit entry + selecting the most recent matching template
  // case (so the demo still navigates somewhere meaningful).
  const appendAudit = useStore((s) => s.appendAudit);
  const addCase = useStore((s) => s.addCase);

  function create(kind: CaseTemplateKind) {
    const template = getTemplate(kind)!;
    const id = `case_${Math.random().toString(36).slice(2, 8)}`;
    const newCase: Case = {
      id,
      title: `${template.name} — new`,
      status: "open",
      severity: template.defaultSeverity,
      assignedTo: currentUserId,
      templateKind: kind,
      createdAt: new Date().toISOString(),
      intelligenceRequirementIds: [],
      indicatorIds: [],
      summary: `New ${template.name.toLowerCase()} investigation. Replace this with the analyst summary that explains why this case matters.`,
      notes: [],
      actions: [],
      timeline: [
        {
          id: `t_${id}_1`,
          at: new Date().toISOString(),
          kind: "case_created",
          actorId: currentUserId,
          summary: `Case created · template ${kind}`,
        },
      ],
    };
    addCase(newCase);
    appendAudit({
      actorId: currentUserId,
      actorKind: "user",
      action: "case.create",
      resourceKind: "case",
      resourceId: id,
      justification: `template:${kind}`,
    });
    onCreate(id);
  }

  return (
    <div className="rounded-xl border border-white/10 bg-card p-4 space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-[15px] font-medium text-[#D6D8D8]">Start from a template</h3>
          <p className="mt-0.5 text-[13px] text-[#D6D8D8]/70">
            Templates pre-populate the typical shape. You can always deviate.
          </p>
        </div>
        <button
          onClick={onClose}
          className="text-[#D6D8D8]/65 hover:text-[#D6D8D8]"
          aria-label="Close template picker"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <ul className="grid grid-cols-1 md:grid-cols-2 gap-2">
        {CASE_TEMPLATES.map((t) => (
          <li key={t.kind}>
            <button
              onClick={() => create(t.kind)}
              className="w-full text-left rounded-lg border border-white/10 bg-white/[0.02] p-3 transition-colors hover:border-white/20 hover:bg-white/[0.04]"
            >
              <div className="text-[15px] font-medium text-[#D6D8D8]">{t.name}</div>
              <p className="mt-0.5 text-[13px] text-[#D6D8D8]/70 leading-snug">{t.tagline}</p>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
