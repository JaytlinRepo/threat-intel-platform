"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useStore } from "@/lib/store";
import { Input } from "@/components/ui/input";
import { CveLinkRelationshipBadge } from "@/components/cve/cve-link-relationship-badge";
import { KevBadge } from "@/components/badges/kev-badge";
import { vulnerabilityHasKevEvidence } from "@/lib/platform-feeds/kev-display";
import {
  filterIndicatorRelatedVulnerabilities,
  linksForVulnerability,
} from "@/lib/vulnerabilities/grounding";
import { normalizeCveId } from "@/lib/platform-feeds/cve-id";
import { mergeRelatedIndicatorIds } from "@/lib/vulnerabilities/grounding";
import { relativeTime } from "@/lib/utils";
import { ChevronRight, Search } from "lucide-react";
import { ExportMenu } from "@/components/export/export-menu";
import { TooltipInfo } from "@/components/ui/tooltip-info";
import { vulnerabilityExportColumns, vulnerabilityExportRows } from "@/lib/export";

export default function VulnerabilitiesPage() {
  const vulnerabilities = useStore((s) => s.vulnerabilities);
  const indicatorCveLinks = useStore((s) => s.indicatorCveLinks ?? []);
  const evidence = useStore((s) => s.evidence);
  const indicators = useStore((s) => s.indicators);

  const [q, setQ] = useState("");

  const indicatorVulns = useMemo(
    () => filterIndicatorRelatedVulnerabilities(vulnerabilities, indicatorCveLinks),
    [vulnerabilities, indicatorCveLinks]
  );

  const exportRows = useMemo(
    () =>
      vulnerabilityExportRows({
        vulnerabilities,
        indicatorCveLinks,
        evidence,
        indicators,
      }),
    [vulnerabilities, indicatorCveLinks, evidence, indicators]
  );

  const filtered = useMemo(() => {
    const query = q.trim().toLowerCase();
    if (!query) return indicatorVulns;
    return indicatorVulns.filter((v) => {
      if (v.cveId.toLowerCase().includes(query)) return true;
      if (v.description?.toLowerCase().includes(query)) return true;
      if (v.tags.some((t) => t.toLowerCase().includes(query))) return true;
      if (v.groundings.some((g) => g.label.toLowerCase().includes(query))) return true;
      const linkedIndicators = mergeRelatedIndicatorIds(v)
        .map((id) => indicators.find((i) => i.id === id))
        .filter(Boolean);
      if (linkedIndicators.some((i) => i!.value.toLowerCase().includes(query))) return true;
      return false;
    });
  }, [indicatorVulns, q, indicators]);

  function primaryIndicatorSummary(vuln: (typeof indicatorVulns)[number]): string {
    const indicatorId = mergeRelatedIndicatorIds(vuln)[0];
    if (!indicatorId) return "";
    const indicator = indicators.find((i) => i.id === indicatorId);
    if (!indicator) return indicatorId;
    return `${indicator.type}: ${indicator.value}`;
  }

  return (
    <div className="space-y-5">
      <header className="max-w-2xl">
        <div className="flex items-center gap-2">
          <h2 className="text-[20px] font-medium text-foreground">
            Indicator-linked vulnerabilities
          </h2>
          <TooltipInfo>
            CVEs appear here only when linked to an indicator in your environment. Platform
            reference corpora (NVD, KEV, EPSS) are stored centrally and materialized when an IOC
            references a CVE — we never show catalog rows without an indicator in your tenant.
          </TooltipInfo>
        </div>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative max-w-md flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-foreground/65" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search indicator-linked CVEs…"
            className="pl-9"
          />
        </div>
        {exportRows.length > 0 && (
          <ExportMenu
            rows={exportRows}
            columns={vulnerabilityExportColumns()}
            filenameStem="indicator-linked-cves"
            sheetName="CVE findings"
            label="Export decisions"
            auditResourceKind="vulnerability"
          />
        )}
      </div>

      <div className="divide-y divide-foreground/[0.06] border-t border-foreground/[0.06]">
        {filtered.length === 0 ? (
          <p className="py-8 text-[15px] leading-relaxed text-foreground/65">
            No indicator-linked CVEs yet. When an investigation or connector ties a vulnerability to
            an IOC in your environment, it will show here with platform reference evidence (NVD,
            KEV, EPSS).
          </p>
        ) : (
          filtered.map((v) => {
            const onKev = vulnerabilityHasKevEvidence(v, evidence);
            const vulnLinks = linksForVulnerability(indicatorCveLinks, v);
            const primaryLink = vulnLinks[0];
            const linkedIndicatorCount = vulnLinks.length;
            return (
              <Link
                key={v.id}
                href={`/intelligence/vulnerabilities/${v.id}`}
                className="group -mx-2 flex items-center gap-4 rounded-md px-2 py-3 transition-colors hover:bg-foreground/[0.03]"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[16px] font-semibold text-foreground">
                      {normalizeCveId(v.cveId)}
                    </span>
                    {primaryLink && (
                      <CveLinkRelationshipBadge type={primaryLink.relationshipType} />
                    )}
                    {onKev && <KevBadge />}
                  </div>
                  <p className="mt-1 text-[14px] text-foreground/75">
                    {primaryIndicatorSummary(v)}
                  </p>
                  {v.description && (
                    <p className="mt-1 line-clamp-2 text-[14px] text-foreground/60">
                      {v.description}
                    </p>
                  )}
                  <p className="mt-2 text-[13px] text-foreground/55">
                    {primaryLink
                      ? `Linked ${relativeTime(primaryLink.linkedAt)} · ${Math.round(primaryLink.confidence * 100)}% confidence`
                      : relativeTime(v.trackedAt)}
                    {linkedIndicatorCount > 1
                      ? ` · ${linkedIndicatorCount} linked IOC${linkedIndicatorCount === 1 ? "" : "s"}`
                      : ""}
                  </p>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-foreground/65 group-hover:text-foreground/70" />
              </Link>
            );
          })
        )}
      </div>
    </div>
  );
}
