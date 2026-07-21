"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import type { ForceGraphMethods, ForceGraphProps } from "react-force-graph-3d";
import { ideExpandRelatedAction } from "@/lib/ide/actions";
import {
  mergePeersIntoGraph,
  MAX_GRAPH_NODES,
  type AssocGraph,
  type AssocGraphNode,
} from "@/lib/ide/lookup-association-graph";
import { paletteNodeColor } from "@/lib/ide/assoc-graph-theme";
import { useAssocPalette } from "@/components/ide/use-assoc-palette";
import type { IndicatorType } from "@/lib/types";

// three.js + the force-graph engine are heavy and browser-only — load them lazily
// so nothing ships until the graph modal is actually opened.
const ForceGraph3D = dynamic(() => import("@/components/ide/force-graph-3d-loader"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full items-center justify-center text-[13px] text-muted-foreground">
      Preparing 3D graph…
    </div>
  ),
});

type SpriteTextCtor = typeof import("three-spritetext").default;

let spriteTextPromise: Promise<SpriteTextCtor> | null = null;
function loadSpriteText(): Promise<SpriteTextCtor> {
  if (!spriteTextPromise) {
    spriteTextPromise = import("three-spritetext").then((m) => m.default);
  }
  return spriteTextPromise;
}

type SizedNode = AssocGraphNode & { val: number };

function nodeLabelText(node: AssocGraphNode): string {
  if (/^hash_/.test(node.type)) return `${node.value.slice(0, 12)}…`;
  return node.value.length > 30 ? `${node.value.slice(0, 29)}…` : node.value;
}

/**
 * Force-directed 3D view of the current indicator and its peers, rendered as
 * shaded spheres — the indicator sits at the nucleus with peers orbiting like
 * electrons. Click a node to expand its own connections into the graph (growing
 * it into a wider infrastructure map); right-click to pivot the Lookup onto it.
 *
 * `mode="browse"` (enterprise clusters): click opens a record via onNodeActivate;
 * no Lookup expand / pivot.
 */
export function LookupAssociationGraph3D({
  graph,
  onPivot,
  preview = false,
  onPreviewClick,
  mode = "lookup",
  onNodeActivate,
}: {
  graph: AssocGraph;
  onPivot?: (value: string, type: IndicatorType) => void;
  /** Compact, non-expanding, auto-rotating thumbnail — clicking opens the full graph. */
  preview?: boolean;
  onPreviewClick?: () => void;
  mode?: "lookup" | "browse";
  /** Browse mode — activate a node (typically open an indicator overlay). */
  onNodeActivate?: (node: AssocGraphNode) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const fgRef = useRef<ForceGraphMethods | undefined>(undefined);
  const [size, setSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const palette = useAssocPalette();
  /** Preview only — tick counter so we can keep the camera framed while forces settle. */
  const previewTickRef = useRef(0);
  const [SpriteText, setSpriteText] = useState<SpriteTextCtor | null>(null);

  // Accumulated graph — starts from the base and grows as nodes are expanded.
  const [current, setCurrent] = useState<AssocGraph>(graph);
  const expandedRef = useRef<Set<string>>(new Set());
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Reset when the underlying indicator (base graph) changes.
  useEffect(() => {
    setCurrent(graph);
    expandedRef.current = new Set();
    setBusyId(null);
    setNotice(null);
    previewTickRef.current = 0;
  }, [graph]);

  // Full graph only — keep three-spritetext out of the preview thumbnail path.
  useEffect(() => {
    if (preview) return;
    let cancelled = false;
    void loadSpriteText().then((ctor) => {
      if (!cancelled) setSpriteText(() => ctor);
    });
    return () => {
      cancelled = true;
    };
  }, [preview]);

  function framePreviewCamera() {
    const fg = fgRef.current;
    if (!fg) return;
    // 0ms snap + tight padding so the thumbnail fills the card from the first frame.
    fg.zoomToFit?.(0, 4);
    const controls = fg.controls?.() as
      | { autoRotate?: boolean; autoRotateSpeed?: number }
      | undefined;
    if (controls) {
      controls.autoRotate = true;
      controls.autoRotateSpeed = 1.6;
    }
  }

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const measure = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const expand = useCallback(
    async (node: AssocGraphNode) => {
      if (busyId || expandedRef.current.has(node.id)) return;
      if (current.nodes.length >= MAX_GRAPH_NODES) {
        setNotice("Graph is at its size limit — right-click a node to look it up instead.");
        return;
      }
      setBusyId(node.id);
      setNotice(null);
      try {
        const { related } = await ideExpandRelatedAction({ value: node.value, type: node.type });
        expandedRef.current.add(node.id);
        if (related.length === 0) {
          setNotice(`No further peers for ${node.value}.`);
        } else {
          setCurrent((g) => mergePeersIntoGraph(g, { value: node.value, type: node.type }, related));
        }
      } catch (err) {
        setNotice(err instanceof Error ? err.message : "Couldn't expand that node.");
      } finally {
        setBusyId(null);
      }
    },
    [busyId, current.nodes.length]
  );

  // ForceGraph3D mutates node/link objects — hand it a copy. Sphere volume scales
  // with connections so hubs read larger; the center stays the nucleus.
  const data = useMemo(() => {
    const degree = new Map<string, number>();
    for (const link of current.links) {
      degree.set(link.source, (degree.get(link.source) ?? 0) + 1);
      degree.set(link.target, (degree.get(link.target) ?? 0) + 1);
    }
    const nodes: SizedNode[] = current.nodes.map((n) => {
      const d = degree.get(n.id) ?? 0;
      // Preview cards are small — bump base sizes so the atom reads large immediately.
      const centerBase = preview ? 22 : 10;
      const peerBase = preview ? 3.5 : 1.5;
      const val =
        n.kind === "center"
          ? Math.min(preview ? 56 : 48, centerBase + d * 2.5)
          : peerBase + Math.min(8, d);
      return { ...n, val };
    });
    return { nodes, links: current.links.map((l) => ({ ...l })) };
  }, [current, preview]);

  const graphProps = {
    graphData: data,
    width: size.w || undefined,
    height: size.h || undefined,
    backgroundColor: "rgba(0,0,0,0)",
    showNavInfo: false,
    // OrbitControls (unlike the default trackball) supports autoRotate — used to
    // spin the thumbnail. The full graph keeps trackball for free rotation.
    controlType: preview ? "orbit" : "trackball",
    nodeRelSize: preview ? 9 : 5,
    nodeResolution: 20,
    nodeOpacity: 0.92,
    enableNodeDrag: !preview,
    nodeVal: (node: SizedNode) => node.val,
    nodeColor: (node: SizedNode) => paletteNodeColor(node, palette),
    nodeLabel: preview
      ? undefined
      : (node: AssocGraphNode) =>
          `${node.value} · ${node.type}${node.relation ? ` · ${node.relation}` : ""}`,
    // Expanded graph: float an always-on text label above each sphere. The mini
    // preview stays label-free for the clean atom look. Skip labels until the
    // lazily loaded SpriteText constructor arrives.
    nodeThreeObjectExtend: !preview && SpriteText != null,
    nodeThreeObject:
      preview || !SpriteText
        ? undefined
        : (node: SizedNode) => {
            const sprite = new SpriteText(nodeLabelText(node));
            sprite.color = palette.text;
            sprite.textHeight = node.kind === "center" ? 5 : 3.5;
            sprite.fontWeight = node.kind === "center" ? "600" : "400";
            // three's Sprite.position isn't surfaced on SpriteText's types.
            (sprite as unknown as { position: { y: number } }).position.y =
              5 * Math.cbrt(node.val || 1) + 5;
            // @ts-expect-error material exists on the sprite at runtime
            if (sprite.material) sprite.material.depthWrite = false;
            return sprite;
          },
    linkColor: () => palette.link,
    linkWidth: 0.5,
    linkOpacity: 0.35,
    linkLabel: (link: { label?: string }) => link.label ?? "",
    linkDirectionalParticles: 2,
    linkDirectionalParticleWidth: 1.6,
    linkDirectionalParticleSpeed: 0.006,
    // Preview: re-frame while settling so it never starts tiny then pops large.
    onEngineTick: preview
      ? () => {
          previewTickRef.current += 1;
          const tick = previewTickRef.current;
          if (tick === 1 || tick % 8 === 0) framePreviewCamera();
        }
      : undefined,
    // Settle → frame the graph; auto-spin the thumbnail so it reads as live.
    onEngineStop: () => {
      const fg = fgRef.current;
      if (!fg) return;
      if (preview) {
        framePreviewCamera();
        return;
      }
      fg.zoomToFit?.(400, 60);
    },
    onNodeClick: preview
      ? () => onPreviewClick?.()
      : mode === "browse"
        ? (node: AssocGraphNode) => onNodeActivate?.(node)
        : (node: AssocGraphNode) => void expand(node),
    onBackgroundClick: preview ? () => onPreviewClick?.() : undefined,
    onNodeRightClick: preview || mode === "browse"
      ? undefined
      : (node: AssocGraphNode) => {
          if (node.kind === "peer") onPivot?.(node.value, node.type);
        },
  };

  return (
    <div ref={containerRef} className="relative h-full w-full">
      {size.w > 0 ? (
        <ForceGraph3D graphRef={fgRef} {...(graphProps as unknown as ForceGraphProps)} />
      ) : null}
      {!preview && busyId && (
        <div className="pointer-events-none absolute left-1/2 top-3 -translate-x-1/2 rounded-md border border-border bg-card/85 px-3 py-1.5 text-[12px] text-muted-foreground shadow-sm backdrop-blur-sm">
          Expanding…
        </div>
      )}
      {!preview && notice && (
        <div className="absolute left-1/2 top-3 -translate-x-1/2 rounded-md border border-border bg-card/90 px-3 py-1.5 text-[12px] text-muted-foreground shadow-sm backdrop-blur-sm">
          {notice}
        </div>
      )}
    </div>
  );
}
