"use client";

import { useEffect, useRef, useState } from "react";

/** ~18 characters per second — steady reveal without burst-then-pause. */
const CHARS_PER_MS = 0.018;
/** Stay slightly behind the live target so new beats append without a visible halt. */
const LAG_BEHIND_CHARS = 14;

/** Streams target text smoothly while active; grows as the target lengthens. */
export function useTypewriterStream(targetText: string, active: boolean) {
  const [displayed, setDisplayed] = useState("");
  const targetRef = useRef(targetText);
  targetRef.current = targetText;

  useEffect(() => {
    if (!active) return;

    setDisplayed((prev) => {
      const target = targetRef.current;
      if (!target) return "";
      if (prev.length > 0) return prev;
      const revealCap = Math.max(0, target.length - LAG_BEHIND_CHARS);
      const seedLen = Math.min(revealCap, 36);
      return target.slice(0, seedLen);
    });

    let raf = 0;
    let lastFrame = performance.now();

    const frame = (now: number) => {
      const elapsed = now - lastFrame;
      lastFrame = now;

      setDisplayed((prev) => {
        const target = targetRef.current;
        if (!target) return "";

        const revealCap = Math.max(0, target.length - LAG_BEHIND_CHARS);
        if (prev.length >= revealCap) return prev;

        const advance = Math.max(1, Math.floor(elapsed * CHARS_PER_MS));
        const nextLen = Math.min(revealCap, prev.length + advance);
        return target.slice(0, nextLen);
      });

      raf = requestAnimationFrame(frame);
    };

    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [active]);

  useEffect(() => {
    if (!active && targetText) {
      setDisplayed(targetText);
    }
  }, [active, targetText]);

  useEffect(() => {
    if (!targetText) setDisplayed("");
  }, [targetText]);

  const caughtUp = displayed.length >= Math.max(0, targetText.length - LAG_BEHIND_CHARS);
  const isStreaming = active;

  return { displayed, isStreaming, caughtUp };
}
