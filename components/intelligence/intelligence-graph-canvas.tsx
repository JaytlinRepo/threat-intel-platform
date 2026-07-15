"use client";

import { useEntityOverlay } from "@/components/shell/entity-overlay";
import { useTheme } from "@/components/shell/theme-provider";
import {
  INTELLIGENCE_GRAPH_CANVAS_H,
  INTELLIGENCE_GRAPH_CANVAS_W,
  intelligenceGraphEdgeColor,
  intelligenceGraphNodeFill,
  truncateGraphLabel,
  type IntelligenceGraphEdge,
  type IntelligenceGraphNode,
} from "@/lib/intelligence-graph";

export function IntelligenceGraphCanvas({
  nodes,
  edges,
  positions,
  focalId,
}: {
  nodes: IntelligenceGraphNode[];
  edges: IntelligenceGraphEdge[];
  positions: Record<string, { x: number; y: number }>;
  focalId: string;
}) {
  const { open } = useEntityOverlay();
  const { theme } = useTheme();
  const ink = theme === "light" ? "#1A1D24" : "#D6D8D8";
  const inkMuted = theme === "light" ? "rgba(26,29,36,0.55)" : "#D6D8D8AA";
  const canvasBg = theme === "light" ? "#F3F3F0" : "#0c0e12";
  const hubFill = theme === "light" ? "#E8E8E4" : "#0c0e12";
  const strokeMuted =
    theme === "light" ? "rgba(26,29,36,0.25)" : "rgba(255,255,255,0.2)";

  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${INTELLIGENCE_GRAPH_CANVAS_W} ${INTELLIGENCE_GRAPH_CANVAS_H}`}
        className="block h-[480px] w-full"
        style={{ backgroundColor: canvasBg }}
        preserveAspectRatio="xMidYMid meet"
      >
        {edges.map((e, idx) => {
          const a = positions[e.from];
          const b = positions[e.to];
          if (!a || !b) return null;
          const stroke = intelligenceGraphEdgeColor(e.kind, e.confidence, theme);
          const dash = e.kind === "inferred" ? "4 4" : undefined;
          return (
            <line
              key={`e-${idx}`}
              x1={a.x}
              y1={a.y}
              x2={b.x}
              y2={b.y}
              stroke={stroke}
              strokeWidth={1.2}
              strokeDasharray={dash}
              opacity={0.55}
            />
          );
        })}
        {nodes.map((n) => {
          const p = positions[n.id];
          if (!p) return null;
          const isFocal = n.id === focalId;
          const fill = intelligenceGraphNodeFill(n, theme);
          const r = isFocal ? 14 : n.kind === "campaign" ? 8 : 6;
          return (
            <g
              key={`n-${n.id}`}
              transform={`translate(${p.x}, ${p.y})`}
              onClick={n.entity ? () => open(n.entity!.kind, n.entity!.id) : undefined}
              style={n.entity ? { cursor: "pointer" } : undefined}
            >
              <circle r={r + 4} fill={hubFill} />
              <circle
                r={r}
                fill={fill}
                stroke={isFocal ? ink : strokeMuted}
                strokeWidth={isFocal ? 2 : 1}
              />
              <text
                x={r + 6}
                y={3}
                fontSize={10}
                fill={isFocal ? ink : inkMuted}
                fontFamily="ui-monospace, SFMono-Regular, monospace"
              >
                {truncateGraphLabel(n.label, isFocal ? 32 : 24)}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
