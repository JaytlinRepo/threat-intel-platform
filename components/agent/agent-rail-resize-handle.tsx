"use client";

import { clampAgentRailWidth } from "@/lib/agent/rail-width";
import { cn } from "@/lib/utils";
import { useCallback, useRef, useState } from "react";

interface AgentRailResizeHandleProps {
  onResize: (width: number) => void;
  onResizeEnd: (width: number) => void;
}

export function AgentRailResizeHandle({ onResize, onResizeEnd }: AgentRailResizeHandleProps) {
  const draggingRef = useRef(false);
  const [dragging, setDragging] = useState(false);

  const finishDrag = useCallback(
    (clientX: number) => {
      if (!draggingRef.current) return;
      draggingRef.current = false;
      setDragging(false);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      onResizeEnd(clampAgentRailWidth(window.innerWidth - clientX));
    },
    [onResizeEnd]
  );

  const onPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      e.preventDefault();
      draggingRef.current = true;
      setDragging(true);
      e.currentTarget.setPointerCapture(e.pointerId);
      document.body.style.cursor = "col-resize";
      document.body.style.userSelect = "none";
      onResize(clampAgentRailWidth(window.innerWidth - e.clientX));
    },
    [onResize]
  );

  const onPointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!draggingRef.current) return;
      onResize(clampAgentRailWidth(window.innerWidth - e.clientX));
    },
    [onResize]
  );

  const onPointerUp = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      e.currentTarget.releasePointerCapture(e.pointerId);
      finishDrag(e.clientX);
    },
    [finishDrag]
  );

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label="Resize agent panel"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      className="group absolute inset-y-0 -left-1.5 z-10 w-3 cursor-col-resize touch-none"
    >
      <div
        className={cn(
          "absolute inset-y-0 left-1/2 w-px -translate-x-1/2 transition-colors",
          dragging
            ? "bg-sky-400/70"
            : "bg-transparent group-hover:bg-sky-400/45 group-active:bg-sky-400/70"
        )}
      />
    </div>
  );
}
