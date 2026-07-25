"use client";

// Template picker — §9.8 + §9.4 manual-creation path

import { useStore } from "@/lib/store";
import { CASE_TEMPLATES, getTemplate } from "@/lib/case-templates";
import type { Case, CaseTemplateKind } from "@/lib/types";
import { X } from "lucide-react";

export function NewCaseTemplateGrid({
  onClose,
  onCreate,
}: {
  onClose: () => void;
  onCreate: (id: string) => void;
}) {
  const currentUserId = useStore((s) => s.currentUserId);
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
    <div className="rounded-xl border border-foreground/[0.08] bg-gradient-to-b from-foreground/[0.03] to-transparent p-4 space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-[15px] font-medium text-foreground">Start from a template</h3>
          <p className="mt-0.5 text-[13px] text-foreground/70">
            Templates pre-populate the typical shape. You can always deviate.
          </p>
        </div>
        <button
          onClick={onClose}
          className="text-foreground/65 hover:text-foreground"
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
              className="w-full text-left rounded-lg border border-foreground/10 bg-foreground/[0.02] p-3 transition-colors hover:border-foreground/20 hover:bg-foreground/[0.04]"
            >
              <div className="text-[15px] font-medium text-foreground">{t.name}</div>
              <p className="mt-0.5 text-[13px] text-foreground/70 leading-snug">{t.tagline}</p>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
