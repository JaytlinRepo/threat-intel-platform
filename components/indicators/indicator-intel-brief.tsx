"use client";

import Link from "next/link";
import { EntityLink } from "@/components/shell/entity-overlay";
import type { ContextLink, IndicatorOpenContext } from "@/lib/indicator-open-context";
import type { IndicatorIntelProfile, IntelSectionId } from "@/lib/indicator-intel-profile";
import type { EntityKind } from "@/lib/entity-overlay-paths";
import type { IndicatorTab } from "@/lib/indicator-detail-tabs";
import {
  ArrowRight,
  Building2,
  Globe2,
  ListChecks,
  Loader2,
  Sparkles,
  Target,
} from "lucide-react";

const SECTION_META: Record<
  IntelSectionId,
  { label: string; icon: typeof Sparkles }
> = {
  assessment: { label: "Assessment", icon: Target },
  platform: { label: "In your platform", icon: Building2 },
  external: { label: "External intelligence", icon: Globe2 },
  actions: { label: "Suggested next steps", icon: ListChecks },
};

function linkEntityKind(kind: ContextLink["kind"]): EntityKind | null {
  switch (kind) {
    case "threat_group":
      return "threat_group";
    case "cluster":
      return "cluster";
    case "indicator":
      return "indicator";
    default:
      return null;
  }
}

function PlatformLinkRow({ link }: { link: ContextLink }) {
  const entityKind = linkEntityKind(link.kind);
  const body = (
    <div className="min-w-0">
      <div className="text-[13px] text-[#D6D8D8]">{link.label}</div>
      {link.detail && (
        <div className="mt-0.5 text-[12px] text-[#D6D8D8]/60 line-clamp-1">{link.detail}</div>
      )}
    </div>
  );

  const rowClass =
    "flex items-center justify-between gap-3 rounded-md border border-white/10 bg-white/[0.02] px-3 py-2 hover:bg-white/[0.04]";

  if (link.kind === "case") {
    return (
      <li>
        <Link href={`/workbench/cases?selected=${encodeURIComponent(link.id)}`} className={rowClass}>
          {body}
          <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#D6D8D8]/45" />
        </Link>
      </li>
    );
  }
  if (link.kind === "ir") {
    return (
      <li>
        <Link href={`/intelligence/requirements/${encodeURIComponent(link.id)}`} className={rowClass}>
          {body}
          <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#D6D8D8]/45" />
        </Link>
      </li>
    );
  }
  if (link.kind === "campaign") {
    return (
      <li>
        <Link
          href={`/workbench/campaigns?q=${encodeURIComponent(link.label)}`}
          className={rowClass}
        >
          {body}
          <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#D6D8D8]/45" />
        </Link>
      </li>
    );
  }
  if (entityKind) {
    return (
      <li>
        <EntityLink kind={entityKind} id={link.id} className={rowClass}>
          {body}
          <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#D6D8D8]/45" />
        </EntityLink>
      </li>
    );
  }
  return (
    <li className="rounded-md border border-white/10 bg-white/[0.02] px-3 py-2">{body}</li>
  );
}

export function IndicatorIntelBrief({
  profile,
  onNavigateTab,
}: {
  profile: IndicatorIntelProfile;
  onNavigateTab?: (tab: IndicatorTab) => void;
}) {
  const AssessmentIcon = SECTION_META.assessment.icon;

  return (
    <section className="rounded-xl border border-sky-400/20 bg-sky-400/[0.03] overflow-hidden">
      <div className="border-b border-white/10 px-4 py-3 md:px-5 flex items-center gap-2">
        <Sparkles className="h-4 w-4 text-sky-300/90" />
        <span className="text-[12px] uppercase tracking-[0.18em] text-sky-200/80">
          Intel brief
        </span>
      </div>

      <div className="grid gap-0 md:grid-cols-2 md:divide-x md:divide-white/10">
        <div className="space-y-4 p-4 md:p-5">
          <div className="flex items-center gap-2 text-[11px] uppercase tracking-widest text-[#D6D8D8]/55">
            <AssessmentIcon className="h-3.5 w-3.5" />
            {SECTION_META.assessment.label}
          </div>
          <div className="space-y-2">
            <h3 className="text-[17px] font-medium text-[#D6D8D8]">
              {profile.assessment.headline}
            </h3>
            <p className="text-[14px] leading-relaxed text-[#D6D8D8]/85">
              {profile.assessment.summary}
            </p>
            <p className="font-mono text-[12px] text-[#D6D8D8]/70">
              {profile.assessment.verdictLine}
            </p>
          </div>
          {profile.assessment.reasoning.length > 0 && (
            <ul className="space-y-1 text-[13px] leading-relaxed text-[#D6D8D8]/75">
              {profile.assessment.reasoning.slice(0, 3).map((line) => (
                <li key={line} className="flex gap-2">
                  <span className="text-[#D6D8D8]/40">·</span>
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="space-y-5 p-4 md:p-5 border-t border-white/10 md:border-t-0">
          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-2 text-[11px] uppercase tracking-widest text-[#D6D8D8]/55">
                <Globe2 className="h-3.5 w-3.5" />
                {SECTION_META.external.label}
              </div>
              {onNavigateTab && profile.external.hasStructuredDetail && (
                <button
                  type="button"
                  onClick={() => onNavigateTab("intelligence")}
                  className="text-[11px] text-sky-300/90 hover:text-sky-200 hover:underline underline-offset-2"
                >
                  Full detail →
                </button>
              )}
            </div>
            {profile.external.loading ? (
              <p className="flex items-center gap-2 text-[13px] text-[#D6D8D8]/60">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Loading vendor context…
              </p>
            ) : profile.external.snapshots.length > 0 ? (
              <ul className="space-y-2">
                {profile.external.snapshots.map((snap) => (
                  <li
                    key={snap.kind}
                    className="rounded-md border border-white/10 bg-white/[0.02] px-3 py-2"
                  >
                    <div className="text-[11px] uppercase tracking-widest text-[#D6D8D8]/50">
                      {snap.name}
                    </div>
                    <p className="mt-1 text-[13px] leading-relaxed text-[#D6D8D8]/85 line-clamp-2">
                      {snap.summary}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[13px] text-[#D6D8D8]/55">
                No external intelligence yet — configure vendors in profile integrations.
              </p>
            )}
          </div>

          {profile.platform.linkCount > 0 && (
            <div>
              <div className="flex items-center justify-between gap-2 mb-2">
                <div className="flex items-center gap-2 text-[11px] uppercase tracking-widest text-[#D6D8D8]/55">
                  <Building2 className="h-3.5 w-3.5" />
                  {SECTION_META.platform.label}
                </div>
                {onNavigateTab && (
                  <button
                    type="button"
                    onClick={() => onNavigateTab("intelligence")}
                    className="text-[11px] text-sky-300/90 hover:text-sky-200 hover:underline underline-offset-2"
                  >
                    View all →
                  </button>
                )}
              </div>
              <ul className="space-y-1.5">
                {profile.platform.links.slice(0, 4).map((link) => (
                  <PlatformLinkRow key={`${link.kind}-${link.id}`} link={link} />
                ))}
              </ul>
            </div>
          )}

          {profile.actions.length > 0 && (
            <div>
              <div className="flex items-center gap-2 text-[11px] uppercase tracking-widest text-[#D6D8D8]/55 mb-2">
                <ListChecks className="h-3.5 w-3.5" />
                {SECTION_META.actions.label}
              </div>
              <ul className="flex flex-wrap gap-1.5">
                {profile.actions.map((action) => (
                  <li
                    key={action}
                    className="rounded-full border border-white/12 bg-white/[0.03] px-2.5 py-1 text-[12px] text-[#D6D8D8]/80"
                  >
                    {action}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
