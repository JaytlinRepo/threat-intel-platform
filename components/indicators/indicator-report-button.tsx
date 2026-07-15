"use client";

import { useEffect, useState } from "react";
import { FileText } from "lucide-react";
import { TLP_OPTIONS } from "@/components/profile/submit-indicator/submit-indicator-shared";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { Sensitivity } from "@/lib/types";

export function IndicatorReportButton({
  defaultSensitivity,
  onGenerate,
  disabled = false,
}: {
  defaultSensitivity: Sensitivity;
  onGenerate: (sensitivity: Sensitivity) => void;
  disabled?: boolean;
}) {
  const [sensitivity, setSensitivity] = useState(defaultSensitivity);

  useEffect(() => {
    setSensitivity(defaultSensitivity);
  }, [defaultSensitivity]);

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <Select
        value={sensitivity}
        onValueChange={(value) => setSensitivity(value as Sensitivity)}
      >
        <SelectTrigger
          className="h-8 w-[10.5rem] border-foreground/15 bg-foreground/[0.03] text-[12px] font-mono"
          aria-label="Report TLP marking"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {TLP_OPTIONS.map((opt) => (
            <SelectItem key={opt.value} value={opt.value}>
              <span className="font-mono">{opt.label}</span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Button variant="outline" size="sm" disabled={disabled} onClick={() => onGenerate(sensitivity)}>
        <FileText className="h-3.5 w-3.5" />
        Report
      </Button>
    </div>
  );
}
