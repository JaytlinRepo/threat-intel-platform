// Overview full-view route: /workbench/indicators/<value> (also accepts a
// legacy /<id>). A non-overview tab lives at /workbench/<tab>/indicators/<value>.

"use client";
import { useParams } from "next/navigation";
import { IndicatorFullView } from "@/components/workbench/indicator-full-view";

export default function IndicatorOverviewRoute() {
  const { id } = useParams<{ id: string }>();
  return <IndicatorFullView param={id} />;
}
