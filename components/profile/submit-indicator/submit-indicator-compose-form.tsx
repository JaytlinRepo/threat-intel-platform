"use client";

import { submitIndicatorPlaceholderForType } from "@/components/profile/submit-indicator/submit-indicator-validation";
import { ActivityTagInput } from "@/components/profile/submit-indicator/activity-tag-input";
import {
  ComposeSelectField,
  FieldLabel,
  fieldHasBlocker,
  invalidControlClass,
  selectTriggerClass,
} from "@/components/profile/submit-indicator/submit-indicator-form-primitives";
import { TLP_OPTIONS } from "@/components/profile/submit-indicator/submit-indicator-shared";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import type { IndicatorType, SubmissionDraft, ValidationFinding } from "@/lib/types";
import { ArrowRight, Loader2 } from "lucide-react";
import { BRAND_PANEL_CLASS } from "@/components/design-system/brand-surface";
import { cn } from "@/lib/utils";

export function SubmitIndicatorComposeForm({
  draft,
  onDraftChange,
  onValidate,
  validating,
  canValidate,
  blockerCount,
  enrichError,
  findings,
}: {
  draft: SubmissionDraft;
  onDraftChange: (draft: SubmissionDraft) => void;
  onValidate: () => void;
  validating?: boolean;
  canValidate: boolean;
  blockerCount: number;
  enrichError?: string | null;
  findings: ValidationFinding[];
}) {
  return (
    <div className={cn(BRAND_PANEL_CLASS, "p-6 md:p-8")}>
      <div>
        <div className="text-[13px] uppercase tracking-[0.18em] text-foreground/70">Compose</div>
        <p className="mt-1 text-[14px] text-foreground/65">
          Incomplete required fields show a red <span className="text-red-400">*</span> and outline.
        </p>
      </div>

      {enrichError && (
        <div className="mt-4 rounded-md border border-amber-400/25 bg-amber-400/[0.08] px-3 py-2.5 text-[13px] text-amber-900 dark:text-amber-200/90">
          {enrichError}
        </div>
      )}

      <div className="mt-5 space-y-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,200px)_1fr]">
          <div className="space-y-1.5">
            <Label className="text-[14px] font-medium text-foreground/80">Indicator type</Label>
            <Select
              value={draft.indicatorType}
              onValueChange={(v) => onDraftChange({ ...draft, indicatorType: v as IndicatorType })}
            >
              <SelectTrigger className={selectTriggerClass}>
                <SelectValue />
              </SelectTrigger>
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
            <FieldLabel invalid={fieldHasBlocker(findings, "value")}>
              Indicator value
            </FieldLabel>
            <Input
              placeholder={submitIndicatorPlaceholderForType(draft.indicatorType)}
              value={draft.value}
              onChange={(e) => onDraftChange({ ...draft, value: e.target.value })}
              className={cn(
                "h-11 font-mono text-[14px]",
                fieldHasBlocker(findings, "value") && invalidControlClass
              )}
              autoComplete="off"
              spellCheck={false}
            />
          </div>
        </div>

        <div className="h-px bg-foreground/10" />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <ComposeSelectField
            label="Source of observation"
            invalid={fieldHasBlocker(findings, "sourceOfObservation")}
          >
            <Select
              value={draft.sourceOfObservation}
              onValueChange={(v) =>
                onDraftChange({
                  ...draft,
                  sourceOfObservation: v as SubmissionDraft["sourceOfObservation"],
                })
              }
            >
              <SelectTrigger
                className={cn(
                  selectTriggerClass,
                  fieldHasBlocker(findings, "sourceOfObservation") && invalidControlClass
                )}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="siem_alert">SIEM alert</SelectItem>
                <SelectItem value="edr_detection">EDR detection</SelectItem>
                <SelectItem value="threat_intel_feed">Threat intel feed</SelectItem>
                <SelectItem value="partner_share">Partner share / ISAC</SelectItem>
                <SelectItem value="external_report">External report</SelectItem>
                <SelectItem value="manual_research">Manual research</SelectItem>
              </SelectContent>
            </Select>
          </ComposeSelectField>

          <ComposeSelectField label="TLP marking">
            <Select
              value={draft.sensitivity}
              onValueChange={(v) =>
                onDraftChange({ ...draft, sensitivity: v as SubmissionDraft["sensitivity"] })
              }
            >
              <SelectTrigger className={selectTriggerClass}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {TLP_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    <span className="font-mono">{opt.label}</span>
                    <span className="ml-2 text-foreground/55">— {opt.hint}</span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </ComposeSelectField>
        </div>

        <ActivityTagInput
          tags={draft.activityTags}
          onChange={(activityTags) => onDraftChange({ ...draft, activityTags })}
          invalid={fieldHasBlocker(findings, "activityTags")}
        />

        <div className="space-y-1.5">
          <FieldLabel invalid={fieldHasBlocker(findings, "contextOfObservation")}>
            Context of observation
          </FieldLabel>
          <Textarea
            rows={4}
            placeholder="Where did you see this, what activity was associated with it, and what made it notable?"
            value={draft.contextOfObservation}
            onChange={(e) => onDraftChange({ ...draft, contextOfObservation: e.target.value })}
            className={cn(
              "text-[14px]",
              fieldHasBlocker(findings, "contextOfObservation") && invalidControlClass
            )}
          />
          <p className="text-[13px] text-foreground/65">
            Analytical reasoning lives here. Auto-enrichment fills technical context separately.
          </p>
        </div>

        <div className="space-y-1.5">
          <Label className="flex items-center gap-1.5 text-[14px] font-medium text-foreground/80">
            Corroborating evidence
            <span className="text-[13px] font-normal text-foreground/55">(optional)</span>
          </Label>
          <Textarea
            rows={3}
            placeholder="Log excerpts, sandbox links, related indicator IDs, screenshots, etc."
            value={draft.corroboratingEvidence}
            onChange={(e) => onDraftChange({ ...draft, corroboratingEvidence: e.target.value })}
            className="text-[14px]"
          />
        </div>

        <div className="flex flex-col gap-3 border-t border-foreground/10 pt-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[13px] text-foreground/60">
            {blockerCount > 0
              ? "Complete required fields before enrichment"
              : "Ready for enrichment"}
          </p>
          <Button
            onClick={onValidate}
            disabled={!canValidate || validating}
            className={cn(
              "bg-primary text-primary-foreground hover:bg-primary/90",
              (!canValidate || validating) && "opacity-60"
            )}
          >
            {validating ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Enriching…
              </>
            ) : (
              <>
                Run validation & enrich <ArrowRight className="h-3.5 w-3.5" />
              </>
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}
