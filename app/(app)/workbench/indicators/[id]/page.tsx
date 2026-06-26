// Deep-link / full-view route for an indicator. Used as the canonical URL when
// the panel-reveal can't fit the user's task (large displays the panel is fine;
// linkable URL state goes here).

"use client";
import { useParams } from "next/navigation";
import Link from "next/link";
import { IndicatorDetailPanel } from "@/components/workbench/indicator-detail-panel";
import { ArrowLeft } from "lucide-react";

export default function IndicatorFullView() {
  const { id } = useParams<{ id: string }>();
  return (
    <div className="space-y-4">
      <Link
        href={`/workbench/indicators?indicator=${encodeURIComponent(id)}`}
        className="inline-flex items-center gap-1 text-[15px] text-[#D6D8D8]/70 hover:text-[#D6D8D8]"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to inventory
      </Link>
      <div className="rounded-xl border border-white/10 bg-card">
        <IndicatorDetailPanel id={id} />
      </div>
    </div>
  );
}
