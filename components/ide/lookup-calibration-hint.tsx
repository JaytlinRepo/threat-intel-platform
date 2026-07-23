"use client";

import { useEffect, useState } from "react";
import { ideBucketReliabilityHintAction } from "@/lib/ide/calibration-hint-action";
import type { Bucket } from "@/lib/types";

/**
 * Move 2 payoff — earned confidence from real-traffic calibration samples.
 * Silent until enough anonymized oracle-labeled rows exist for this bucket.
 */
export function LookupCalibrationHint({ bucket }: { bucket: Bucket }) {
  const [line, setLine] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void ideBucketReliabilityHintAction(bucket).then((hint) => {
      if (!cancelled) setLine(hint?.line ?? null);
    });
    return () => {
      cancelled = true;
    };
  }, [bucket]);

  if (!line) return null;

  return (
    <p className="mt-1.5 text-[11px] leading-snug text-foreground/60" role="status">
      {line}
    </p>
  );
}
