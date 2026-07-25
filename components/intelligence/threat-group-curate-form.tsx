"use client";

import { useState } from "react";
import type { ThreatGroup } from "@/lib/types";
import {
  formatThreatGroupAliasesForInput,
  parseThreatGroupAliasInput,
} from "@/lib/threat-group-curation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";

export interface ThreatGroupCurateValues {
  canonicalName: string;
  aliases: string[];
  motivation: string;
  origin: string;
  active: boolean;
}

export function ThreatGroupCurateForm({
  initial,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial: ThreatGroupCurateValues;
  submitLabel: string;
  onSubmit: (values: ThreatGroupCurateValues) => void;
  onCancel?: () => void;
}) {
  const [canonicalName, setCanonicalName] = useState(initial.canonicalName);
  const [aliasesRaw, setAliasesRaw] = useState(formatThreatGroupAliasesForInput(initial.aliases));
  const [motivation, setMotivation] = useState(initial.motivation);
  const [origin, setOrigin] = useState(initial.origin);
  const [active, setActive] = useState(initial.active);
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const name = canonicalName.trim();
    if (!name) {
      setError("Canonical name is required.");
      return;
    }
    if (!motivation.trim()) {
      setError("Motivation is required.");
      return;
    }
    if (!origin.trim()) {
      setError("Origin is required.");
      return;
    }
    setError(null);
    onSubmit({
      canonicalName: name,
      aliases: parseThreatGroupAliasInput(aliasesRaw),
      motivation: motivation.trim(),
      origin: origin.trim(),
      active,
    });
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-xl border border-foreground/[0.08] bg-gradient-to-b from-foreground/[0.03] to-transparent p-5 space-y-4"
    >
      <div className="space-y-1.5">
        <Label htmlFor="tg-canonical-name" className="text-[13px] text-foreground/80">
          Canonical name
        </Label>
        <Input
          id="tg-canonical-name"
          value={canonicalName}
          onChange={(e) => setCanonicalName(e.target.value)}
          className="border-foreground/10 bg-foreground/[0.04] dark:bg-black/20 text-[14px] text-foreground"
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="tg-aliases" className="text-[13px] text-foreground/80">
          Aliases
        </Label>
        <Textarea
          id="tg-aliases"
          rows={4}
          value={aliasesRaw}
          onChange={(e) => setAliasesRaw(e.target.value)}
          placeholder="One per line or comma-separated"
          className="border-foreground/10 bg-foreground/[0.04] dark:bg-black/20 text-[14px] text-foreground placeholder:text-foreground/65"
        />
        <p className="text-[12px] text-foreground/55">
          All aliases resolve to this canonical record in search and attribution.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="tg-motivation" className="text-[13px] text-foreground/80">
            Motivation
          </Label>
          <Input
            id="tg-motivation"
            value={motivation}
            onChange={(e) => setMotivation(e.target.value)}
            className="border-foreground/10 bg-foreground/[0.04] dark:bg-black/20 text-[14px] text-foreground"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="tg-origin" className="text-[13px] text-foreground/80">
            Origin
          </Label>
          <Input
            id="tg-origin"
            value={origin}
            onChange={(e) => setOrigin(e.target.value)}
            className="border-foreground/10 bg-foreground/[0.04] dark:bg-black/20 text-[14px] text-foreground"
          />
        </div>
      </div>

      <label className="flex items-center gap-2 text-[14px] text-foreground/85">
        <input
          type="checkbox"
          checked={active}
          onChange={(e) => setActive(e.target.checked)}
          className="rounded border-foreground/20"
        />
        Active threat actor
      </label>

      {error && <p className="text-[13px] text-red-700 dark:text-red-300">{error}</p>}

      <div className="flex flex-wrap gap-2 pt-1">
        <Button type="submit" className="bg-primary text-primary-foreground hover:bg-primary/90">
          {submitLabel}
        </Button>
        {onCancel && (
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}
