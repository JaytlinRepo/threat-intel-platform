"use client";

import Link from "next/link";
import { EntityLink } from "@/components/shell/entity-overlay";
import { KevBadge } from "@/components/badges/kev-badge";
import { CveLinkAiDirectionPanel } from "@/components/cve/cve-link-ai-direction";
import { CveLinkRelationshipBadge } from "@/components/cve/cve-link-relationship-badge";
import { vulnerabilityHasKevEvidence } from "@/lib/platform-feeds/kev-display";
import { normalizeCveId } from "@/lib/platform-feeds/cve-id";
import { linksForIndicator } from "@/lib/vulnerabilities/cve-links";
import { vulnerabilityIdForCve } from "@/lib/vulnerabilities/indicator-cve";
import type { Evidence, IndicatorCveLink, Vulnerability } from "@/lib/types";
import { relativeTime } from "@/lib/utils";
import { workbenchCaseHref } from "@/lib/workbench-tabs";
import { ShieldAlert } from "lucide-react";

export function IndicatorRelatedVulnerabilities({
  indicatorId,
  vulnerabilities,
  indicatorCveLinks,
  evidence,
}: {
  indicatorId: string;
  vulnerabilities: Vulnerability[];
  indicatorCveLinks: IndicatorCveLink[];
  evidence: Evidence[];
}) {
  const links = linksForIndicator(indicatorCveLinks, indicatorId);
  if (links.length === 0) return null;

  return (
    <div className="rounded-lg border border-foreground/10 bg-foreground/[0.02] p-4">
      <div className="mb-3 flex items-center gap-2">
        <ShieldAlert className="h-3.5 w-3.5 text-foreground/70" />
        <div className="text-[12px] uppercase tracking-[0.18em] text-foreground/70">
          Related CVEs · {links.length}
        </div>
      </div>
      <ul className="space-y-3">
        {links.map((link) => {
          const vuln =
            vulnerabilities.find((v) => v.id === vulnerabilityIdForCve(link.cveId)) ??
            vulnerabilities.find((v) => v.cveId === link.cveId);
          const onKev = vuln ? vulnerabilityHasKevEvidence(vuln, evidence) : false;
          return (
            <li key={link.id} className="space-y-2">
              <EntityLink
                kind="vulnerability"
                id={vuln?.id ?? vulnerabilityIdForCve(link.cveId)}
                className="block rounded-md border border-foreground/10 bg-card px-3 py-2.5 hover:bg-foreground/[0.04]"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-[15px] font-medium text-foreground">
                    {normalizeCveId(link.cveId)}
                  </span>
                  <CveLinkRelationshipBadge type={link.relationshipType} />
                  {onKev && <KevBadge />}
                </div>
                {link.context && (
                  <p className="mt-1 line-clamp-2 text-[14px] leading-relaxed text-foreground/70">
                    {link.context}
                  </p>
                )}
                <p className="mt-1.5 text-[12px] text-foreground/55">
                  Linked {relativeTime(link.linkedAt)} · {Math.round(link.confidence * 100)}%
                  confidence
                  {link.caseId ? (
                    <>
                      {" "}
                      ·{" "}
                      <Link
                        href={workbenchCaseHref(link.caseId)}
                        className="hover:underline"
                        onClick={(e) => e.stopPropagation()}
                      >
                        case
                      </Link>
                    </>
                  ) : null}
                </p>
              </EntityLink>
              <CveLinkAiDirectionPanel link={link} />
            </li>
          );
        })}
      </ul>
    </div>
  );
}
