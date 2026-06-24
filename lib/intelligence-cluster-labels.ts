import type { ComputedCluster } from "@/lib/clusters";

export const CLUSTER_BRIDGE_TYPE_LABEL: Record<ComputedCluster["bridgeType"], string> = {
  infra_fingerprint: "Infrastructure fingerprint",
  transitive_artifact: "Transitive artifact bridge",
  graph_path: "Hidden graph path",
  campaign_choreography: "Campaign choreography",
  composite_weak_signals: "Composite weak signals",
  cross_dimension: "Cross-dimension convergence",
  attribution_overlap: "Attribution overlap",
  activity_window: "Activity window",
  source_pipeline: "Source pipeline",
  user_defined: "Analyst-defined rule",
};
