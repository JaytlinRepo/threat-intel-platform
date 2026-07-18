"use client";

import ForceGraph3D from "react-force-graph-3d";

// next/dynamic doesn't forward `ref` through to react-force-graph-3d, so the graph
// instance (zoomToFit / controls / cameraPosition) is passed as a NORMAL prop
// (`graphRef`) — plain props cross the dynamic boundary fine — and attached here.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export default function ForceGraph3DLoader({ graphRef, ...props }: any) {
  return <ForceGraph3D ref={graphRef} {...props} />;
}
