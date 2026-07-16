// Tab-scoped full-view route: /workbench/<tab>/indicators/<value>. The tab sits
// before "indicators" (e.g. /workbench/intelligence/indicators/185.220.101.42).
// An unrecognized tab falls back to overview, which the full-view then
// normalizes to /workbench/indicators/<value>.

"use client";
import { useParams } from "next/navigation";
import { IndicatorFullView } from "@/components/workbench/indicator-full-view";
import { parseIndicatorTab } from "@/lib/indicator-detail-tabs";

export default function IndicatorTabRoute() {
  const { tab, value } = useParams<{ tab: string; value: string }>();
  return <IndicatorFullView param={value} tab={parseIndicatorTab(tab) ?? undefined} />;
}
