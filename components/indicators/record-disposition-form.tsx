"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { BypassCause, ControlKind, DispositionOutcome } from "@/lib/types";

const CONTROL_KINDS: ControlKind[] = [
  "edr",
  "siem",
  "ngfw",
  "email_gateway",
  "proxy",
  "dns_security",
  "soar",
];

const OUTCOMES: DispositionOutcome[] = [
  "blocked",
  "bypassed",
  "false_positive",
  "no_encounter",
  "pending",
];

const BYPASS_CAUSES: BypassCause[] = [
  "deployment_failure",
  "coverage_gap",
  "timing_gap",
  "control_failure",
  "policy_override",
  "not_applicable",
];

function label(value: string): string {
  return value.replace(/_/g, " ");
}

export function RecordDispositionForm({
  onSubmit,
}: {
  onSubmit: (input: {
    controlKind: ControlKind;
    outcome: DispositionOutcome;
    bypassCause?: BypassCause;
    notes?: string;
  }) => void;
}) {
  const [controlKind, setControlKind] = useState<ControlKind>("edr");
  const [outcome, setOutcome] = useState<DispositionOutcome>("blocked");
  const [bypassCause, setBypassCause] = useState<BypassCause>("timing_gap");
  const [notes, setNotes] = useState("");

  return (
    <form
      className="space-y-3 rounded-md border border-foreground/10 bg-foreground/[0.02] p-4"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit({
          controlKind,
          outcome,
          bypassCause: outcome === "bypassed" ? bypassCause : undefined,
          notes: notes.trim() || undefined,
        });
        setNotes("");
      }}
    >
      <div className="text-[13px] font-medium text-foreground">Record disposition</div>
      <p className="text-[12px] text-foreground/65">
        Log what your detection stack did with this indicator — blocked, bypassed, or marked false positive.
      </p>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1.5 text-[12px] text-foreground/70">
          Control
          <select
            value={controlKind}
            onChange={(e) => setControlKind(e.target.value as ControlKind)}
            className="w-full rounded-md border border-foreground/10 bg-foreground/[0.04] dark:bg-black/20 px-2.5 py-2 text-[13px] text-foreground"
          >
            {CONTROL_KINDS.map((kind) => (
              <option key={kind} value={kind}>
                {label(kind)}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1.5 text-[12px] text-foreground/70">
          Outcome
          <select
            value={outcome}
            onChange={(e) => setOutcome(e.target.value as DispositionOutcome)}
            className="w-full rounded-md border border-foreground/10 bg-foreground/[0.04] dark:bg-black/20 px-2.5 py-2 text-[13px] text-foreground"
          >
            {OUTCOMES.map((value) => (
              <option key={value} value={value}>
                {label(value)}
              </option>
            ))}
          </select>
        </label>
      </div>

      {outcome === "bypassed" && (
        <label className="block space-y-1.5 text-[12px] text-foreground/70">
          Bypass cause
          <select
            value={bypassCause}
            onChange={(e) => setBypassCause(e.target.value as BypassCause)}
            className="w-full rounded-md border border-foreground/10 bg-foreground/[0.04] dark:bg-black/20 px-2.5 py-2 text-[13px] text-foreground"
          >
            {BYPASS_CAUSES.map((value) => (
              <option key={value} value={value}>
                {label(value)}
              </option>
            ))}
          </select>
        </label>
      )}

      <label className="block space-y-1.5 text-[12px] text-foreground/70">
        Notes (optional)
        <Textarea
          rows={2}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="What happened in your environment?"
          className="text-[13px]"
        />
      </label>

      <Button type="submit" size="sm" className="bg-primary text-primary-foreground hover:bg-primary/90">
        Save disposition
      </Button>
    </form>
  );
}
