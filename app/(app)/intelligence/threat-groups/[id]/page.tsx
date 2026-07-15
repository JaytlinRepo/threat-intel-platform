"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { ThreatGroupDetailPanel } from "@/components/intelligence/threat-group-detail-panel";

export default function ThreatGroupRecord() {
  const params = useParams<{ id: string }>();

  return (
    <div className="space-y-6">
      <Link
        href="/intelligence/threat-groups"
        className="inline-flex items-center gap-1.5 text-[14px] text-foreground/70 hover:text-foreground"
      >
        <ArrowLeft className="h-3 w-3" />
        Threat Actors
      </Link>
      <ThreatGroupDetailPanel id={params.id} />
    </div>
  );
}
