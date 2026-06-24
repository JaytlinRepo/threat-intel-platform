"use client";

import { useEntityOverlay } from "@/components/shell/entity-overlay";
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

  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${INTELLIGENCE_GRAPH_CANVAS_W} ${INTELLIGENCE_GRAPH_CANVAS_H}`}
        className="block w-full h-[480px] bg-[#0c0e12]"
        preserveAspectRatio="xMidYMid meet"
      >
        {edges.map((e, idx) => {
          const a = positions[e.from];
          const b = positions[e.to];
          if (!a || !b) return null;
          const stroke = intelligenceGraphEdgeColor(e.kind, e.confidence);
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
          const fill = intelligenceGraphNodeFill(n);
          const r = isFocal ? 14 : n.kind === "campaign" ? 8 : 6;
          return (
            <g
              key={`n-${n.id}`}
              transform={`translate(${p.x}, ${p.y})`}
              onClick={n.entity ? () => open(n.entity!.kind, n.entity!.id) : undefined}
              style={n.entity ? { cursor: "pointer" } : undefined}
            >
              <circle r={r + 4} fill="#0c0e12" />
              <circle
                r={r}
                fill={fill}
                stroke={isFocal ? "#D6D8D8" : "rgba(255,255,255,0.2)"}
                strokeWidth={isFocal ? 2 : 1}
              />
              <text
                x={r + 6}
                y={3}
                fontSize={10}
                fill={isFocal ? "#D6D8D8" : "#D6D8D8AA"}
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
