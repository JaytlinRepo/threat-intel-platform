"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { VulnerabilityDetailPanel } from "@/components/intelligence/vulnerability-detail-panel";

export default function VulnerabilityRecordPage() {
  const params = useParams<{ id: string }>();

  return (
    <div className="space-y-6">
      <Link
        href="/intelligence/vulnerabilities"
        className="inline-flex items-center gap-1.5 text-[14px] text-foreground/70 hover:text-foreground"
      >
        <ArrowLeft className="h-3 w-3" />
        Vulnerabilities
      </Link>
      <VulnerabilityDetailPanel id={params.id} />
    </div>
  );
}
