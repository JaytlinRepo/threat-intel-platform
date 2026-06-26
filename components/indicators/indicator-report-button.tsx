"use client";

import { FileText } from "lucide-react";
import { Button } from "@/components/ui/button";

export function IndicatorReportButton({ onGenerate }: { onGenerate: () => void }) {
  return (
    <Button variant="outline" size="sm" onClick={onGenerate}>
      <FileText className="h-3.5 w-3.5" />
      Report
    </Button>
  );
}
