"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

/** Type a line out character-by-character; restarts when the text changes. */
function useTypedLine(text: string): { typed: string; done: boolean } {
  const [count, setCount] = useState(0);
  const ref = useRef(text);
  ref.current = text;
  useEffect(() => {
    setCount(0);
    const interval = window.setInterval(() => {
      setCount((c) => (c >= ref.current.length ? c : c + 1));
    }, 26);
    return () => window.clearInterval(interval);
  }, [text]);
  return { typed: text.slice(0, count), done: count >= text.length };
}

/**
 * "Thinking out loud" narration log — a process narrated to itself in light
 * gray, one thought per line, the newest one typing out. The window is capped
 * to a few lines and auto-scrolls to the latest thought so it never stretches
 * down the surface. Shared by the agent rail and the lookup assessment.
 */
export function ThinkingNarration({
  lines,
  active = true,
  className,
}: {
  lines: string[];
  /** When true, the newest line types out with a caret + pulsing indicator. */
  active?: boolean;
  className?: string;
}) {
  const lastIndex = lines.length - 1;
  const { typed, done } = useTypedLine(active ? lines[lastIndex] ?? "" : "");

  const scrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [lines.length, typed]);

  if (lines.length === 0) return null;

  return (
    <div className={cn("flex w-full min-w-0 justify-start", className)}>
      <div className="flex min-w-0 max-w-full items-start gap-2">
        <span
          className={cn(
            "mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-[#D6D8D8]/35",
            active && "animate-pulse"
          )}
          aria-hidden
        />
        <div
          ref={scrollRef}
          className={cn(
            "max-h-[7.25rem] min-w-0 overflow-hidden text-[12px] italic leading-relaxed text-[#D6D8D8]/45",
            lines.length > 4 && "[mask-image:linear-gradient(to_bottom,transparent,#000_20px)]"
          )}
        >
          {lines.map((line, index) => {
            const isLast = index === lastIndex;
            const showTyping = isLast && active;
            return (
              <p
                key={`${index}-${line.slice(0, 12)}`}
                className={cn(
                  "break-words [overflow-wrap:anywhere]",
                  isLast ? "text-[#D6D8D8]/55" : "text-[#D6D8D8]/35"
                )}
              >
                {showTyping ? typed : line}
                {showTyping && !done && (
                  <span className="ml-0.5 inline-block h-[0.85em] w-[2px] translate-y-[1px] animate-pulse bg-[#D6D8D8]/40 align-baseline" />
                )}
              </p>
            );
          })}
        </div>
      </div>
    </div>
  );
}
