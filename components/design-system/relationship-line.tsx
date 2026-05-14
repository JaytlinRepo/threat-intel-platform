// RelationshipLine — design-system primitive.
//
// A typed, directional visual for how entities relate. Replaces flat link-and-
// badge pairs with a labeled connector that communicates *kind of relationship*
// and *strength*, not just "thing exists."
//
// Relationship kinds are an enumerated, controlled vocabulary — adding a new
// kind is intentional, not ad-hoc. Line weight encodes confidence (0..1).
//
// Variants:
//   - inline       single horizontal row, for use inside cards
//   - stacked      vertical list of relationships for an association panel
//   - graph-edge   for use as the edge primitive inside an SVG graph view
//
// Knows nothing about the entity types it connects — takes source + target
// labels and an entity kind tag so the consumer can color/icon appropriately.

import Link from "next/link";
import { cn } from "@/lib/utils";
import {
  Activity,
  Briefcase,
  Database,
  Layers,
  Target,
  Users,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

export type RelationshipKind =
  | "attributed_to"
  | "part_of_campaign"
  | "infrastructure_overlap"
  | "behavioral_cooccurrence"
  | "targets"
  | "references";

export type RelationshipEntityKind =
  | "indicator"
  | "threat_group"
  | "campaign"
  | "infrastructure"
  | "case"
  | "ir";

export type RelationshipLineVariant = "inline" | "stacked" | "graph-edge";

interface RelationshipEntity {
  label: string;
  kind: RelationshipEntityKind;
  href?: string;
}

interface RelationshipLineProps {
  source: RelationshipEntity;
  target: RelationshipEntity;
  kind: RelationshipKind;
  /** 0..1 confidence — drives line weight and opacity */
  confidence?: number;
  variant?: RelationshipLineVariant;
  className?: string;
}

const KIND_LABEL: Record<RelationshipKind, string> = {
  attributed_to: "attributed to",
  part_of_campaign: "part of",
  infrastructure_overlap: "shares infra with",
  behavioral_cooccurrence: "co-occurs with",
  targets: "targets",
  references: "references",
};

const ENTITY_ICON: Record<RelationshipEntityKind, LucideIcon> = {
  indicator: Database,
  threat_group: Users,
  campaign: Activity,
  infrastructure: Layers,
  case: Briefcase,
  ir: Target,
};

function lineWeight(confidence: number | undefined): { stroke: number; opacity: number } {
  const c = confidence ?? 0.7;
  // Visible at low confidence but clearly thinner.
  return { stroke: 1 + c * 2, opacity: 0.4 + c * 0.6 };
}

export function RelationshipLine({
  source,
  target,
  kind,
  confidence,
  variant = "inline",
  className,
}: RelationshipLineProps) {
  const { stroke, opacity } = lineWeight(confidence);

  if (variant === "graph-edge") {
    // Caller is responsible for positioning inside an SVG.
    return (
      <g className={className}>
        <line
          x1="0"
          y1="0"
          x2="100%"
          y2="0"
          stroke="currentColor"
          strokeWidth={stroke}
          opacity={opacity}
        />
        <text x="50%" y="-4" textAnchor="middle" fontSize="10" className="fill-[#D6D8D8]/55">
          {KIND_LABEL[kind]}
        </text>
      </g>
    );
  }

  if (variant === "stacked") {
    return (
      <div
        className={cn(
          "grid grid-cols-[1fr_auto_1fr] items-center gap-2 rounded-md border border-white/10 bg-card px-3 py-2",
          className
        )}
      >
        <EntityCell entity={source} align="left" />
        <Connector kind={kind} stroke={stroke} opacity={opacity} layout="stacked" />
        <EntityCell entity={target} align="right" />
      </div>
    );
  }

  // inline
  return (
    <span
      className={cn(
        "inline-flex items-center gap-2 align-middle text-[14px] text-[#D6D8D8]/80",
        className
      )}
    >
      <EntityCell entity={source} align="left" inline />
      <Connector kind={kind} stroke={stroke} opacity={opacity} layout="inline" />
      <EntityCell entity={target} align="right" inline />
    </span>
  );
}

function EntityCell({
  entity,
  align,
  inline,
}: {
  entity: RelationshipEntity;
  align: "left" | "right";
  inline?: boolean;
}) {
  const Icon = ENTITY_ICON[entity.kind];
  const content = (
    <span
      className={cn(
        "inline-flex items-center gap-1.5",
        align === "right" && "justify-end",
        inline ? "text-[14px]" : "text-[15px]"
      )}
    >
      {align === "left" && <Icon className="h-3 w-3 text-[#D6D8D8]/70 shrink-0" aria-hidden />}
      <span className="truncate font-medium text-[#D6D8D8]">{entity.label}</span>
      {align === "right" && <Icon className="h-3 w-3 text-[#D6D8D8]/70 shrink-0" aria-hidden />}
    </span>
  );
  if (entity.href) {
    return (
      <Link href={entity.href} className="min-w-0 hover:underline underline-offset-2">
        {content}
      </Link>
    );
  }
  return <span className="min-w-0">{content}</span>;
}

function Connector({
  kind,
  stroke,
  opacity,
  layout,
}: {
  kind: RelationshipKind;
  stroke: number;
  opacity: number;
  layout: "inline" | "stacked";
}) {
  // SVG connector with the kind label centered above the line.
  const width = layout === "inline" ? 64 : 100;
  return (
    <svg width={width} height={18} aria-hidden className="shrink-0">
      <line
        x1="0"
        y1="14"
        x2={width - 6}
        y2="14"
        stroke="currentColor"
        strokeWidth={stroke}
        opacity={opacity}
        className="text-[#D6D8D8]/70"
      />
      {/* Arrowhead */}
      <polygon
        points={`${width - 8},10 ${width},14 ${width - 8},18`}
        fill="currentColor"
        opacity={opacity}
        className="text-[#D6D8D8]/70"
      />
      <text
        x={width / 2}
        y="8"
        textAnchor="middle"
        fontSize="9"
        className="fill-[#D6D8D8]/55"
        style={{ textTransform: "lowercase" }}
      >
        {KIND_LABEL[kind]}
      </text>
    </svg>
  );
}
