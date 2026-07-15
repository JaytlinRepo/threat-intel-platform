"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { ClusterDetailPanel } from "@/components/intelligence/cluster-detail-panel";

export default function ClusterDetailPage() {
  const params = useParams<{ id: string }>();

  return (
    <div className="space-y-6">
      <Link
        href="/intelligence/clusters"
        className="inline-flex items-center gap-1.5 text-[14px] text-foreground/70 hover:text-foreground"
      >
        <ArrowLeft className="h-3 w-3" />
        All clusters
      </Link>
      <ClusterDetailPanel id={params.id} />
    </div>
  );
}
