"use client";

import { type MutableRefObject } from "react";
import ForceGraph3D, {
  type ForceGraphMethods,
  type ForceGraphProps,
} from "react-force-graph-3d";

// next/dynamic doesn't forward `ref` through to react-force-graph-3d, so the graph
// instance (zoomToFit / controls / cameraPosition) is passed as a NORMAL prop
// (`graphRef`) — plain props cross the dynamic boundary fine — and attached here.
export default function ForceGraph3DLoader({
  graphRef,
  ...props
}: ForceGraphProps & {
  graphRef?: MutableRefObject<ForceGraphMethods | undefined>;
}) {
  return <ForceGraph3D ref={graphRef} {...props} />;
}
