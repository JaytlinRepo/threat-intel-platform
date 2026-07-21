/**
 * Compact IRE (Individual Research Environment) snapshot for the investigation agent.
 * Data lives in browser localStorage — this is a read-only view for replies and intent.
 */

import {
  findAnalystNode,
  type AnalystNode,
  type AnalystWorkspace,
} from "@/lib/analyst-workspace";

export type AgentIreNodeSummary = {
  id: string;
  parentId: string | null;
  kind: AnalystNode["kind"];
  name: string;
  /** Truncated note body for context answers. */
  bodyPreview?: string;
  entityKind?: string;
  entityLabel?: string;
  chartKind?: string;
};

export type AgentIreWorkspaceContext = {
  nodeCount: number;
  selectedId: string | null;
  selected?: AgentIreNodeSummary & { body?: string };
  nodes: AgentIreNodeSummary[];
};

const BODY_PREVIEW_MAX = 120;
const BODY_FULL_MAX = 4000;

function summarizeNode(node: AnalystNode): AgentIreNodeSummary {
  const summary: AgentIreNodeSummary = {
    id: node.id,
    parentId: node.parentId,
    kind: node.kind,
    name: node.name,
  };
  if (node.kind === "note" && node.body) {
    summary.bodyPreview =
      node.body.length > BODY_PREVIEW_MAX
        ? `${node.body.slice(0, BODY_PREVIEW_MAX)}…`
        : node.body;
  }
  if (node.kind === "entity" && node.entity) {
    summary.entityKind = node.entity.entityKind;
    summary.entityLabel = node.entity.label;
  }
  if (node.kind === "chart" && node.chartKind) {
    summary.chartKind = node.chartKind;
  }
  return summary;
}

export function buildAgentIreWorkspaceContext(
  workspace: AnalystWorkspace
): AgentIreWorkspaceContext {
  const nodes = workspace.nodes.map(summarizeNode);
  const selectedNode = findAnalystNode(workspace, workspace.selectedId);
  const selected = selectedNode
    ? {
        ...summarizeNode(selectedNode),
        body:
          selectedNode.kind === "note" && selectedNode.body
            ? selectedNode.body.length > BODY_FULL_MAX
              ? `${selectedNode.body.slice(0, BODY_FULL_MAX)}…`
              : selectedNode.body
            : undefined,
      }
    : undefined;

  return {
    nodeCount: workspace.nodes.length,
    selectedId: workspace.selectedId,
    selected,
    nodes,
  };
}

export function formatIreWorkspaceSummary(ire: AgentIreWorkspaceContext): string {
  const folders = ire.nodes.filter((node) => node.kind === "folder");
  const files = ire.nodes.filter((node) => node.kind !== "folder");
  const lines = files.slice(0, 24).map((node) => {
    const kind = node.kind === "entity" && node.entityKind ? node.entityKind : node.kind;
    return `- **${node.name}** (${kind})`;
  });
  const more =
    files.length > 24 ? `\n…and ${files.length - 24} more items.` : "";
  const selectedLine = ire.selected
    ? `\n\n**Open now:** ${ire.selected.name} (${ire.selected.kind})`
    : "";
  const bodyLine =
    ire.selected?.body != null && ire.selected.body.length > 0
      ? `\n\nNote body:\n${ire.selected.body}`
      : "";

  return (
    `**IRE** (Individual Research Environment) — ${folders.length} folders, ${files.length} items (saved on this device).` +
    (lines.length > 0 ? `\n\n${lines.join("\n")}${more}` : "\n\nDirectory is empty aside from default folders.") +
    selectedLine +
    bodyLine
  );
}

export function isIreListQuestion(question: string): boolean {
  const lower = question.toLowerCase();
  if (!/\b(ire|individual research environment|scratchpad|personal investigation)\b/.test(lower)) {
    // Allow "what's in my directory" when already on IRE — caller checks surface.
    if (!/\b(my (notes|directory|workspace)|directory contents|list (my )?notes)\b/.test(lower)) {
      return false;
    }
  }
  return (
    /\b(what('s| is) in|list|show|what do i have|contents of)\b/.test(lower) ||
    /\b(my (notes|directory|ire)|directory contents)\b/.test(lower)
  );
}

export function findIreNodeByName(
  ire: AgentIreWorkspaceContext,
  name: string
): AgentIreNodeSummary | undefined {
  const needle = name.trim().toLowerCase();
  if (!needle) return undefined;
  // Exact match only — substring matching ("Notes" → "Investigation Notes") made
  // agent deletes dangerously broad with no undo.
  return ire.nodes.find((node) => node.name.toLowerCase() === needle);
}
