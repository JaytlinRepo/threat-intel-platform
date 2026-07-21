"use client";

import { useMemo } from "react";
import { FileText, Layers } from "lucide-react";
import { ScoredIndicatorEntityLink } from "@/components/intelligence/intelligence-detail-shared";
import { useStore, useSourcesMap, useEvidenceByIndicatorId } from "@/lib/store";
import {
  ARRIVAL_KIND_LABEL,
  sourceDocumentArrivalKind,
} from "@/lib/source-document";
import type { Indicator } from "@/lib/types";
import { relativeTime } from "@/lib/utils";
import { AddToAnalystButton } from "@/components/analyst/add-to-analyst-button";

const SOURCE_OF_OBSERVATION_LABEL: Record<string, string> = {
  siem_alert: "SIEM alert",
  edr_detection: "EDR detection",
  threat_intel_feed: "Threat intel feed",
  partner_share: "Partner share",
  external_report: "External report",
  manual_research: "Manual research",
};

const GROUP_MEMBER_DISPLAY_LIMIT = 50;

export function GroupDetailPanel({ id }: { id: string }) {
  const sourceDocuments = useStore((s) => s.sourceDocuments);
  const indicators = useStore((s) => s.indicators);
  const users = useStore((s) => s.users);
  const evidenceByIndicatorId = useEvidenceByIndicatorId();
  const sources = useSourcesMap();

  const doc = sourceDocuments.find((d) => d.id === id);
  const indicatorsById = useMemo(
    () => new Map(indicators.map((indicator) => [indicator.id, indicator])),
    [indicators]
  );
  const members = useMemo(() => {
    if (!doc) return [] as Indicator[];
    return doc.indicatorIds
      .map((indicatorId) => indicatorsById.get(indicatorId))
      .filter((indicator): indicator is Indicator => Boolean(indicator));
  }, [doc, indicatorsById]);
  const visibleMembers = members.slice(0, GROUP_MEMBER_DISPLAY_LIMIT);

  if (!doc) {
    return <p className="text-[15px] text-foreground/70">Group not found.</p>;
  }

  const kind = sourceDocumentArrivalKind(doc);
  const Icon = kind === "report" ? FileText : Layers;
  const submitter = users.find((user) => user.id === doc.uploadedBy);

  return (
    <div className="space-y-5">
      <header className="space-y-2">
        <div className="flex items-center gap-2">
          <Icon className="h-4 w-4 text-foreground/70" />
          <span className="text-[12px] uppercase tracking-[0.18em] text-foreground/70">
            {ARRIVAL_KIND_LABEL[kind]}
          </span>
        </div>
        <h2 className="text-[18px] font-medium tracking-tight text-foreground">{doc.filename}</h2>
        <p className="text-[13px] text-foreground/70">
          {SOURCE_OF_OBSERVATION_LABEL[doc.sourceOfObservation] ??
            doc.sourceOfObservation.replace(/_/g, " ")}
          {" · "}
          {relativeTime(doc.uploadedAt)}
          {submitter ? ` · ${submitter.fullName}` : null}
        </p>
        <AddToAnalystButton entityKind="group" entityId={doc.id} label={doc.filename} />
      </header>

      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-md border border-foreground/10 px-3 py-2">
          <div className="text-[11px] uppercase tracking-[0.14em] text-foreground/50">
            Indicators
          </div>
          <div className="mt-1 font-mono text-[16px] tabular-nums text-foreground">
            {members.length}
          </div>
        </div>
        <div className="rounded-md border border-foreground/10 px-3 py-2">
          <div className="text-[11px] uppercase tracking-[0.14em] text-foreground/50">
            Arrival
          </div>
          <div className="mt-1 text-[14px] text-foreground">{ARRIVAL_KIND_LABEL[kind]}</div>
        </div>
      </div>

      <section className="space-y-2">
        <div className="text-[12px] uppercase tracking-[0.16em] text-foreground/55">
          Came in together
        </div>
        {members.length === 0 ? (
          <p className="text-[13px] text-foreground/70">No indicators linked to this group.</p>
        ) : (
          <>
            <ul className="divide-y divide-foreground/[0.06] rounded-md border border-foreground/10">
              {visibleMembers.map((indicator) => (
                <li key={indicator.id} className="px-2.5 py-2">
                  <ScoredIndicatorEntityLink
                    indicator={indicator}
                    evidence={evidenceByIndicatorId.get(indicator.id) ?? []}
                    sources={sources}
                    evidenceAlreadyScoped
                  />
                </li>
              ))}
            </ul>
            {members.length > visibleMembers.length ? (
              <p className="text-[12px] text-foreground/70">
                Showing {visibleMembers.length} of {members.length}
              </p>
            ) : null}
          </>
        )}
      </section>

      {doc.textPreview ? (
        <section className="space-y-2">
          <div className="text-[12px] uppercase tracking-[0.16em] text-foreground/55">
            Preview
          </div>
          <pre className="max-h-40 overflow-auto rounded-md border border-foreground/10 bg-foreground/[0.03] p-2.5 font-mono text-[11px] leading-relaxed text-foreground/75 whitespace-pre-wrap">
            {doc.textPreview}
          </pre>
        </section>
      ) : null}
    </div>
  );
}
