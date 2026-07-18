"use client";

import { useEffect, useRef, useState } from "react";
import {
  BRIEF_BEAT_INTERVAL_MS,
  BRIEF_HOLDING_AFTER_BEATS_MS,
} from "@/components/indicators/indicator-brief-hook-helpers";
import { nextHoldingLine } from "@/lib/indicator-brief-thinking-trace";

/**
 * Reveal `beats` one line at a time, then cycle holding lines while `active` —
 * the same "thinking out loud" narration the indicator brief uses. Returns the
 * accumulated lines to feed <ThinkingNarration>.
 */
const MAX_HOLDING_LINES = 6;

export function useThinkingBeats(beats: string[], active: boolean): string[] {
  const [lines, setLines] = useState<string[]>(() => (beats.length > 0 ? [beats[0]!] : []));
  const beatsRef = useRef(beats);
  beatsRef.current = beats;

  useEffect(() => {
    if (!active) return;
    const b = beatsRef.current;
    let idx = 0;
    let lastHolding = "";
    let holdingCount = 0;
    setLines(b.length > 0 ? [b[0]!] : []);
    let timeout: number | undefined;

    const tick = () => {
      const next = idx + 1;
      if (next < b.length) {
        idx = next;
        setLines((prev) => [...prev, b[next]!]);
        timeout = window.setTimeout(tick, BRIEF_BEAT_INTERVAL_MS);
        return;
      }
      if (holdingCount >= MAX_HOLDING_LINES) {
        return;
      }
      holdingCount += 1;
      const holding = nextHoldingLine(lastHolding);
      lastHolding = holding;
      setLines((prev) => [...prev, holding]);
      timeout = window.setTimeout(tick, BRIEF_HOLDING_AFTER_BEATS_MS);
    };

    timeout = window.setTimeout(tick, BRIEF_BEAT_INTERVAL_MS);
    return () => window.clearTimeout(timeout);
  }, [active]);

  return lines;
}
