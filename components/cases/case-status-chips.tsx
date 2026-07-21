// Small status/severity presentation helpers shared by the case detail panel.

import { useStore } from "@/lib/store";
import { cn } from "@/lib/utils";
import type { Case, CaseStatus } from "@/lib/types";
import { CheckCircle2, ChevronRight, FileText, Plus, Shield, Workflow } from "lucide-react";

export function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="text-[11px] uppercase tracking-[0.18em] text-foreground/70">{children}</div>
  );
}

export function StatusBadge({ status }: { status: CaseStatus }) {
  const map: Record<CaseStatus, { cls: string; label: string }> = {
    open: { cls: "border-sky-400/30 bg-sky-400/10 text-sky-300", label: "Open" },
    in_progress: { cls: "border-sky-400/30 bg-sky-400/10 text-sky-300", label: "In progress" },
    suspended: {
      cls: "border-amber-400/30 bg-amber-400/10 text-amber-800 dark:text-amber-300",
      label: "Suspended",
    },
    resolved_true_positive: {
      cls: "border-emerald-400/30 bg-emerald-400/10 text-emerald-300",
      label: "Resolved · TP",
    },
    resolved_false_positive: {
      cls: "border-foreground/15 bg-foreground/[0.04] dark:bg-black/20 text-foreground/70",
      label: "Resolved · FP",
    },
    resolved_benign_true: {
      cls: "border-foreground/15 bg-foreground/[0.04] dark:bg-black/20 text-foreground/70",
      label: "Resolved · benign-true",
    },
    resolved_scope_changed: {
      cls: "border-foreground/15 bg-foreground/[0.04] dark:bg-black/20 text-foreground/70",
      label: "Resolved · rescoped",
    },
    closed_confirmed: {
      cls: "border-emerald-400/30 bg-emerald-400/10 text-emerald-300",
      label: "Resolved · TP",
    },
    closed_false_positive: {
      cls: "border-foreground/15 bg-foreground/[0.04] dark:bg-black/20 text-foreground/70",
      label: "Resolved · FP",
    },
    closed_no_action: {
      cls: "border-foreground/15 bg-foreground/[0.04] dark:bg-black/20 text-foreground/70",
      label: "Resolved · benign",
    },
    cold: { cls: "border-foreground/10 bg-transparent text-foreground/65", label: "Cold" },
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

export function SeverityChip({ sev }: { sev: Case["severity"] }) {
  const map: Record<Case["severity"], { cls: string; label: string }> = {
    routine: { cls: "text-foreground/70", label: "routine" },
    elevated: { cls: "text-amber-800 dark:text-amber-300", label: "elevated" },
    critical: { cls: "text-red-700 dark:text-red-300", label: "critical" },
  };
  const m = map[sev];
  return (
    <span className={cn("font-mono uppercase tracking-widest", m.cls)}>· {m.label}</span>
  );
}

export function ResolutionButton({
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
          : "border-foreground/15 bg-foreground/[0.03] text-foreground hover:bg-foreground/[0.06]"
      )}
    >
      {label}
    </button>
  );
}

export const TIMELINE_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  case_created: Plus,
  case_state_change: ChevronRight,
  indicator_added: Workflow,
  evidence_added: FileText,
  note_added: FileText,
  action_taken: Shield,
  disposition_received: CheckCircle2,
  handoff: ChevronRight,
};

export function renderWithMentions(body: string, users: ReturnType<typeof useStore.getState>["users"]) {
  // Render @mentions as bold spans linking the mentioned user (resolves "@username" → user.username/displayName)
  const parts = body.split(/(@\w+)/g);
  return parts.map((p, i) => {
    if (!p.startsWith("@")) return p;
    const handle = p.slice(1);
    const u = users.find((u) => u.id === `u_${handle}` || u.fullName?.toLowerCase().includes(handle.toLowerCase()));
    return (
      <span key={i} className="rounded bg-foreground/[0.06] dark:bg-black/40 px-1 font-medium text-foreground">
        @{u?.fullName ?? handle}
      </span>
    );
  });
}
