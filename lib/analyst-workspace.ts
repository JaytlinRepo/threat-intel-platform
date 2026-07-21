/**
 * Personal IRE (Individual Research Environment) directory — IDE-style folders +
 * notes/attributes/charts/
 * entity shortcuts. Local-only per tenant/user; not shared with teammates.
 */

import { BRAND_API_NAMESPACE } from "@/lib/brand";
import type { EntityKind } from "@/lib/entity-overlay-paths";

export type AnalystChartKind = "type_mix" | "disposition" | "score_ranks";
export type AnalystChartScope = "pinned" | "inventory";

/** Entities that can live as shortcuts in the IRE directory. */
export type AnalystEntityKind =
  | EntityKind
  | "case"
  | "campaign"
  | "source"
  | "group"
  | "intelligence_requirement";

export type AnalystNodeKind = "folder" | "note" | "attributes" | "chart" | "entity";

export interface AnalystAttribute {
  id: string;
  key: string;
  value: string;
}

export interface AnalystEntityRef {
  entityKind: AnalystEntityKind;
  entityId: string;
  /** Denormalized label for the tree when the source record is missing. */
  label: string;
}

export interface AnalystNode {
  id: string;
  parentId: string | null;
  kind: AnalystNodeKind;
  name: string;
  sortOrder: number;
  body?: string;
  attributes?: AnalystAttribute[];
  chartKind?: AnalystChartKind;
  chartScope?: AnalystChartScope;
  entity?: AnalystEntityRef;
}

export interface AnalystWorkspace {
  version: 2;
  updatedAt: string;
  title: string;
  nodes: AnalystNode[];
  selectedId: string | null;
  /** Open editor tabs (node ids), left-to-right. */
  openTabIds: string[];
}

/** Legacy v1 shape — migrated on load. */
interface AnalystWorkspaceV1 {
  version: 1;
  updatedAt?: string;
  title?: string;
  blocks?: Array<{
    id: string;
    kind: "note" | "attributes" | "pinned_indicators" | "chart";
    title: string;
    body?: string;
    attributes?: AnalystAttribute[];
    indicatorIds?: string[];
    chartKind?: AnalystChartKind;
    chartScope?: AnalystChartScope;
  }>;
}

export const ANALYST_CHART_KIND_LABEL: Record<AnalystChartKind, string> = {
  type_mix: "Type mix",
  disposition: "Disposition outcomes",
  score_ranks: "Score ranks",
};

export const ANALYST_ENTITY_KIND_LABEL: Record<AnalystEntityKind, string> = {
  indicator: "Indicator",
  threat_group: "Threat actor",
  cluster: "Cluster",
  vulnerability: "Vulnerability",
  case: "Case",
  campaign: "Campaign",
  source: "Source",
  group: "Group",
  intelligence_requirement: "Intelligence requirement",
};

export const INBOX_FOLDER_ID = "folder_inbox";
export const INVESTIGATIONS_FOLDER_ID = "folder_investigations";

function storageKey(tenantId: string, userId: string): string {
  return `${BRAND_API_NAMESPACE}:analyst-workspace:${tenantId}:${userId}`;
}

/** localStorage key for this tenant/user IRE blob — used by cross-tab sync. */
export function analystWorkspaceStorageKey(tenantId: string, userId: string): string {
  return storageKey(tenantId, userId);
}

export type AnalystWorkspaceSaveResult =
  | { ok: true; workspace: AnalystWorkspace }
  | { ok: false; reason: "ssr" | "quota" | "stale" };

export function newAnalystId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

export function defaultAnalystWorkspace(): AnalystWorkspace {
  const noteId = newAnalystId("note");
  return {
    version: 2,
    updatedAt: new Date().toISOString(),
    title: "IRE directory",
    selectedId: noteId,
    openTabIds: [noteId],
    nodes: [
      {
        id: INBOX_FOLDER_ID,
        parentId: null,
        kind: "folder",
        name: "Inbox",
        sortOrder: 0,
      },
      {
        id: INVESTIGATIONS_FOLDER_ID,
        parentId: null,
        kind: "folder",
        name: "Investigations",
        sortOrder: 1,
      },
      {
        id: noteId,
        parentId: INVESTIGATIONS_FOLDER_ID,
        kind: "note",
        name: "Scratch notes",
        sortOrder: 0,
        body: "",
      },
    ],
  };
}

function migrateV1(legacy: AnalystWorkspaceV1): AnalystWorkspace {
  const nodes: AnalystNode[] = [
    {
      id: INBOX_FOLDER_ID,
      parentId: null,
      kind: "folder",
      name: "Inbox",
      sortOrder: 0,
    },
    {
      id: INVESTIGATIONS_FOLDER_ID,
      parentId: null,
      kind: "folder",
      name: "Investigations",
      sortOrder: 1,
    },
  ];
  let order = 0;
  for (const block of legacy.blocks ?? []) {
    if (block.kind === "pinned_indicators") {
      const folderId = newAnalystId("folder");
      nodes.push({
        id: folderId,
        parentId: INBOX_FOLDER_ID,
        kind: "folder",
        name: block.title || "Pinned indicators",
        sortOrder: order++,
      });
      let pinOrder = 0;
      for (const indicatorId of block.indicatorIds ?? []) {
        nodes.push({
          id: newAnalystId("ent"),
          parentId: folderId,
          kind: "entity",
          name: indicatorId,
          sortOrder: pinOrder++,
          entity: {
            entityKind: "indicator",
            entityId: indicatorId,
            label: indicatorId,
          },
        });
      }
      continue;
    }
    if (block.kind === "note") {
      nodes.push({
        id: block.id.startsWith("ab_") ? block.id : newAnalystId("note"),
        parentId: INVESTIGATIONS_FOLDER_ID,
        kind: "note",
        name: block.title,
        sortOrder: order++,
        body: block.body ?? "",
      });
      continue;
    }
    if (block.kind === "attributes") {
      nodes.push({
        id: block.id.startsWith("ab_") ? block.id : newAnalystId("attr"),
        parentId: INVESTIGATIONS_FOLDER_ID,
        kind: "attributes",
        name: block.title,
        sortOrder: order++,
        attributes: block.attributes ?? [],
      });
      continue;
    }
    if (block.kind === "chart") {
      nodes.push({
        id: block.id.startsWith("ab_") ? block.id : newAnalystId("chart"),
        parentId: INVESTIGATIONS_FOLDER_ID,
        kind: "chart",
        name: block.title,
        sortOrder: order++,
        chartKind: block.chartKind ?? "type_mix",
        chartScope: block.chartScope ?? "pinned",
      });
    }
  }
  return {
    version: 2,
    updatedAt: legacy.updatedAt ?? new Date().toISOString(),
    title: legacy.title ?? "IRE directory",
    nodes,
    selectedId: nodes.find((n) => n.kind !== "folder")?.id ?? INBOX_FOLDER_ID,
    openTabIds: (() => {
      const first = nodes.find((n) => n.kind !== "folder")?.id;
      return first ? [first] : [];
    })(),
  };
}

export function normalizeAnalystWorkspace(raw: unknown): AnalystWorkspace {
  if (!raw || typeof raw !== "object") return defaultAnalystWorkspace();
  const record = raw as { version?: number };
  if (record.version === 1) return migrateV1(raw as AnalystWorkspaceV1);
  if (record.version !== 2) return defaultAnalystWorkspace();
  const workspace = raw as AnalystWorkspace;
  if (!Array.isArray(workspace.nodes)) return defaultAnalystWorkspace();
  const nodeIds = new Set(workspace.nodes.map((node) => node.id));
  const openTabIds = (Array.isArray(workspace.openTabIds) ? workspace.openTabIds : [])
    .filter((id) => nodeIds.has(id));
  let selectedId = workspace.selectedId && nodeIds.has(workspace.selectedId) ? workspace.selectedId : null;
  if (selectedId && !openTabIds.includes(selectedId)) {
    openTabIds.push(selectedId);
  }
  if (!selectedId && openTabIds.length > 0) {
    selectedId = openTabIds[openTabIds.length - 1] ?? null;
  }
  return {
    ...workspace,
    version: 2,
    nodes: workspace.nodes,
    selectedId,
    openTabIds,
    title: workspace.title || "IRE directory",
    updatedAt: workspace.updatedAt || new Date().toISOString(),
  };
}

export function loadAnalystWorkspace(tenantId: string, userId: string): AnalystWorkspace {
  if (typeof window === "undefined") return defaultAnalystWorkspace();
  try {
    const raw = localStorage.getItem(storageKey(tenantId, userId));
    if (!raw) return defaultAnalystWorkspace();
    return normalizeAnalystWorkspace(JSON.parse(raw) as unknown);
  } catch {
    return defaultAnalystWorkspace();
  }
}

export function saveAnalystWorkspace(
  tenantId: string,
  userId: string,
  workspace: AnalystWorkspace
): AnalystWorkspaceSaveResult {
  if (typeof window === "undefined") return { ok: false, reason: "ssr" };
  const key = storageKey(tenantId, userId);
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const existing = normalizeAnalystWorkspace(JSON.parse(raw) as unknown);
      const existingAt = Date.parse(existing.updatedAt);
      const localAt = Date.parse(workspace.updatedAt);
      if (
        Number.isFinite(existingAt) &&
        Number.isFinite(localAt) &&
        existingAt > localAt
      ) {
        return { ok: false, reason: "stale" };
      }
    }
    const next: AnalystWorkspace = {
      ...workspace,
      version: 2,
      updatedAt: new Date().toISOString(),
    };
    localStorage.setItem(key, JSON.stringify(next));
    return { ok: true, workspace: next };
  } catch {
    return { ok: false, reason: "quota" };
  }
}

export function childrenOf(nodes: AnalystNode[], parentId: string | null): AnalystNode[] {
  return nodes
    .filter((node) => node.parentId === parentId)
    .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
}

export function openAnalystTab(
  workspace: AnalystWorkspace,
  nodeId: string
): AnalystWorkspace {
  if (!workspace.nodes.some((node) => node.id === nodeId)) return workspace;
  const current = workspace.openTabIds ?? [];
  const openTabIds = current.includes(nodeId) ? current : [...current, nodeId];
  return { ...workspace, openTabIds, selectedId: nodeId };
}

export function closeAnalystTab(
  workspace: AnalystWorkspace,
  nodeId: string
): AnalystWorkspace {
  const current = workspace.openTabIds ?? [];
  const index = current.indexOf(nodeId);
  if (index < 0) {
    return workspace.selectedId === nodeId
      ? { ...workspace, selectedId: current[0] ?? null }
      : workspace;
  }
  const openTabIds = current.filter((id) => id !== nodeId);
  let selectedId = workspace.selectedId;
  if (selectedId === nodeId) {
    selectedId =
      openTabIds[Math.min(index, openTabIds.length - 1)] ??
      openTabIds[openTabIds.length - 1] ??
      null;
  }
  return { ...workspace, openTabIds, selectedId };
}

export function closeOtherAnalystTabs(
  workspace: AnalystWorkspace,
  keepId: string
): AnalystWorkspace {
  const current = workspace.openTabIds ?? [];
  if (!current.includes(keepId)) return workspace;
  return { ...workspace, openTabIds: [keepId], selectedId: keepId };
}

export function findAnalystNode(
  workspace: AnalystWorkspace,
  id: string | null | undefined
): AnalystNode | undefined {
  if (!id) return undefined;
  return workspace.nodes.find((node) => node.id === id);
}

export function collectEntityShortcutIds(
  workspace: AnalystWorkspace,
  entityKind: AnalystEntityKind = "indicator"
): string[] {
  const ids = new Set<string>();
  for (const node of workspace.nodes) {
    if (node.kind !== "entity" || !node.entity) continue;
    if (node.entity.entityKind === entityKind) ids.add(node.entity.entityId);
  }
  return [...ids];
}

/** @deprecated use collectEntityShortcutIds */
export function collectPinnedIndicatorIds(workspace: AnalystWorkspace): string[] {
  return collectEntityShortcutIds(workspace, "indicator");
}

export function nextSortOrder(nodes: AnalystNode[], parentId: string | null): number {
  const siblings = childrenOf(nodes, parentId);
  if (siblings.length === 0) return 0;
  return Math.max(...siblings.map((node) => node.sortOrder)) + 1;
}

export function createFolderNode(
  workspace: AnalystWorkspace,
  parentId: string | null,
  name = "New folder"
): { workspace: AnalystWorkspace; node: AnalystNode } {
  const node: AnalystNode = {
    id: newAnalystId("folder"),
    parentId,
    kind: "folder",
    name,
    sortOrder: nextSortOrder(workspace.nodes, parentId),
  };
  return {
    node,
    workspace: openAnalystTab(
      { ...workspace, nodes: [...workspace.nodes, node] },
      node.id
    ),
  };
}

export function createContentNode(
  workspace: AnalystWorkspace,
  parentId: string | null,
  kind: Exclude<AnalystNodeKind, "folder" | "entity">,
  name?: string
): { workspace: AnalystWorkspace; node: AnalystNode } {
  const defaults: Record<typeof kind, { name: string; patch: Partial<AnalystNode> }> = {
    note: { name: "Untitled note", patch: { body: "" } },
    attributes: {
      name: "Attributes",
      patch: { attributes: [{ id: newAnalystId("attr"), key: "", value: "" }] },
    },
    chart: {
      name: "Chart",
      patch: { chartKind: "type_mix", chartScope: "pinned" },
    },
  };
  const preset = defaults[kind];
  const node: AnalystNode = {
    id: newAnalystId(kind === "attributes" ? "attrs" : kind),
    parentId,
    kind,
    name: name ?? preset.name,
    sortOrder: nextSortOrder(workspace.nodes, parentId),
    ...preset.patch,
  };
  return {
    node,
    workspace: openAnalystTab(
      { ...workspace, nodes: [...workspace.nodes, node] },
      node.id
    ),
  };
}

export function renameAnalystNode(
  workspace: AnalystWorkspace,
  nodeId: string,
  name: string
): AnalystWorkspace {
  const trimmed = name.trim() || "Untitled";
  return {
    ...workspace,
    nodes: workspace.nodes.map((node) =>
      node.id === nodeId ? { ...node, name: trimmed } : node
    ),
  };
}

export function updateAnalystNode(
  workspace: AnalystWorkspace,
  nodeId: string,
  patch: Partial<AnalystNode>
): AnalystWorkspace {
  return {
    ...workspace,
    nodes: workspace.nodes.map((node) =>
      node.id === nodeId ? { ...node, ...patch, id: node.id, kind: node.kind } : node
    ),
  };
}

export function deleteAnalystNode(
  workspace: AnalystWorkspace,
  nodeId: string
): AnalystWorkspace {
  const toDelete = new Set<string>();
  function walk(id: string) {
    toDelete.add(id);
    for (const child of workspace.nodes) {
      if (child.parentId === id) walk(child.id);
    }
  }
  walk(nodeId);
  const nodes = workspace.nodes.filter((node) => !toDelete.has(node.id));
  const openTabIds = (workspace.openTabIds ?? []).filter((id) => !toDelete.has(id));
  let selectedId = workspace.selectedId;
  if (!selectedId || toDelete.has(selectedId)) {
    selectedId = openTabIds[openTabIds.length - 1] ?? null;
  }
  return { ...workspace, nodes, openTabIds, selectedId };
}

export function moveAnalystNode(
  workspace: AnalystWorkspace,
  nodeId: string,
  parentId: string | null
): AnalystWorkspace {
  if (nodeId === parentId) return workspace;
  // Prevent moving a folder into itself / descendant
  if (parentId) {
    let cursor: string | null = parentId;
    while (cursor) {
      if (cursor === nodeId) return workspace;
      cursor = workspace.nodes.find((n) => n.id === cursor)?.parentId ?? null;
    }
  }
  return {
    ...workspace,
    nodes: workspace.nodes.map((node) =>
      node.id === nodeId
        ? { ...node, parentId, sortOrder: nextSortOrder(workspace.nodes, parentId) }
        : node
    ),
  };
}

export interface AddToAnalystInput {
  entityKind: AnalystEntityKind;
  entityId: string;
  label: string;
  /** Defaults to Inbox. */
  parentId?: string | null;
}

export function addEntityToAnalystDirectory(
  workspace: AnalystWorkspace,
  input: AddToAnalystInput
): { workspace: AnalystWorkspace; node: AnalystNode; created: boolean } {
  const parentId = input.parentId === undefined ? INBOX_FOLDER_ID : input.parentId;
  const existing = workspace.nodes.find(
    (node) =>
      node.kind === "entity" &&
      node.entity?.entityKind === input.entityKind &&
      node.entity.entityId === input.entityId &&
      node.parentId === parentId
  );
  if (existing) {
    return {
      created: false,
      node: existing,
      workspace: openAnalystTab(workspace, existing.id),
    };
  }
  const node: AnalystNode = {
    id: newAnalystId("ent"),
    parentId,
    kind: "entity",
    name: input.label,
    sortOrder: nextSortOrder(workspace.nodes, parentId),
    entity: {
      entityKind: input.entityKind,
      entityId: input.entityId,
      label: input.label,
    },
  };
  return {
    created: true,
    node,
    workspace: openAnalystTab(
      { ...workspace, nodes: [...workspace.nodes, node] },
      node.id
    ),
  };
}

export function entityHrefForAnalyst(entity: AnalystEntityRef): string {
  switch (entity.entityKind) {
    case "indicator":
      return `/workbench/indicators/${entity.entityId}`;
    case "threat_group":
      return `/intelligence/threat-groups/${entity.entityId}`;
    case "cluster":
      return `/intelligence/clusters/${entity.entityId}`;
    case "vulnerability":
      return `/intelligence/vulnerabilities/${entity.entityId}`;
    case "case":
      return `/workbench/cases?selected=${encodeURIComponent(entity.entityId)}`;
    case "campaign":
      return `/workbench/campaigns?selected=${encodeURIComponent(entity.entityId)}`;
    case "source":
      return `/intelligence/sources`;
    case "group":
      return `/workbench/groups?selected=${encodeURIComponent(entity.entityId)}`;
    case "intelligence_requirement":
      return `/intelligence/requirements/${entity.entityId}`;
  }
}
