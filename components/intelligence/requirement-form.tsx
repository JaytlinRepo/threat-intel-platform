"use client";

import { useState } from "react";
import type { IntelligenceRequirement, User } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export interface RequirementFormValues {
  pir: string;
  description: string;
  priority: IntelligenceRequirement["priority"];
  owner: string;
  active: boolean;
}

export function RequirementForm({
  initial,
  users,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial: RequirementFormValues;
  users: User[];
  submitLabel: string;
  onSubmit: (values: RequirementFormValues) => void;
  onCancel?: () => void;
}) {
  const [values, setValues] = useState(initial);
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!values.pir.trim()) {
      setError("Title is required.");
      return;
    }
    if (!values.description.trim()) {
      setError("Description is required.");
      return;
    }
    if (!values.owner) {
      setError("Owner is required.");
      return;
    }
    setError(null);
    onSubmit(values);
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 rounded-xl border border-foreground/[0.08] bg-gradient-to-b from-foreground/[0.03] to-transparent p-5">
      <div className="space-y-1.5">
        <label className="text-[12px] uppercase tracking-[0.18em] text-foreground/65">
          Requirement title
        </label>
        <Input
          value={values.pir}
          onChange={(e) => setValues((v) => ({ ...v, pir: e.target.value }))}
          placeholder="PIR-5: Credential market monitoring"
          className="border-foreground/15 bg-foreground/[0.03]"
        />
      </div>

      <div className="space-y-1.5">
        <label className="text-[12px] uppercase tracking-[0.18em] text-foreground/65">
          Description
        </label>
        <textarea
          value={values.description}
          onChange={(e) => setValues((v) => ({ ...v, description: e.target.value }))}
          rows={3}
          placeholder="What question is this requirement trying to answer?"
          className="w-full rounded-md border border-foreground/15 bg-foreground/[0.03] px-3 py-2 text-[14px] text-foreground placeholder:text-foreground/65 focus:outline-none focus:ring-1 focus:ring-foreground/20"
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label className="text-[12px] uppercase tracking-[0.18em] text-foreground/65">
            Priority
          </label>
          <Select
            value={values.priority}
            onValueChange={(priority) =>
              setValues((v) => ({
                ...v,
                priority: priority as IntelligenceRequirement["priority"],
              }))
            }
          >
            <SelectTrigger className="border-foreground/15 bg-foreground/[0.03]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="p0">P0 — critical</SelectItem>
              <SelectItem value="p1">P1 — elevated</SelectItem>
              <SelectItem value="p2">P2 — routine</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <label className="text-[12px] uppercase tracking-[0.18em] text-foreground/65">
            Owner
          </label>
          <Select
            value={values.owner}
            onValueChange={(owner) => setValues((v) => ({ ...v, owner }))}
          >
            <SelectTrigger className="border-foreground/15 bg-foreground/[0.03]">
              <SelectValue placeholder="Select owner…" />
            </SelectTrigger>
            <SelectContent>
              {users.map((u) => (
                <SelectItem key={u.id} value={u.id}>
                  {u.fullName}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <label className="flex items-center gap-2 text-[14px] text-foreground/85">
        <input
          type="checkbox"
          checked={values.active}
          onChange={(e) => setValues((v) => ({ ...v, active: e.target.checked }))}
          className="rounded border-foreground/20"
        />
        Active — included in relevance ranking and coverage
      </label>

      {error && <p className="text-[13px] text-red-700 dark:text-red-300/90">{error}</p>}

      <div className="flex flex-wrap items-center gap-2 pt-1">
        <Button type="submit" size="sm" className="bg-primary text-primary-foreground hover:bg-primary/90">
          {submitLabel}
        </Button>
        {onCancel && (
          <Button type="button" variant="outline" size="sm" onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}
