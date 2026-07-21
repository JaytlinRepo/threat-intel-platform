/**
 * Client store for the Analyst directory — hydrates/persists localStorage and
 * lets any surface call addEntity without being on /analyst.
 */

import { create } from "zustand";
import {
  addEntityToAnalystDirectory,
  closeAnalystTab,
  closeOtherAnalystTabs,
  createContentNode,
  createFolderNode,
  defaultAnalystWorkspace,
  deleteAnalystNode,
  loadAnalystWorkspace,
  moveAnalystNode,
  openAnalystTab,
  renameAnalystNode,
  saveAnalystWorkspace,
  updateAnalystNode,
  type AddToAnalystInput,
  type AnalystNode,
  type AnalystNodeKind,
  type AnalystWorkspace,
} from "@/lib/analyst-workspace";

interface AnalystDirectoryState {
  tenantId: string | null;
  userId: string | null;
  workspace: AnalystWorkspace;
  hydrated: boolean;
  hydrate: (tenantId: string, userId: string) => void;
  setSelected: (id: string | null) => void;
  openTab: (id: string) => void;
  closeTab: (id: string) => void;
  closeOtherTabs: (keepId: string) => void;
  rename: (nodeId: string, name: string) => void;
  updateNode: (nodeId: string, patch: Partial<AnalystNode>) => void;
  remove: (nodeId: string) => void;
  move: (nodeId: string, parentId: string | null) => void;
  createFolder: (parentId: string | null, name?: string) => string;
  createContent: (
    parentId: string | null,
    kind: Exclude<AnalystNodeKind, "folder" | "entity">,
    name?: string
  ) => string;
  addEntity: (input: AddToAnalystInput) => { created: boolean; nodeId: string };
}

function persist(get: () => AnalystDirectoryState, workspace: AnalystWorkspace) {
  const { tenantId, userId } = get();
  if (tenantId && userId) saveAnalystWorkspace(tenantId, userId, workspace);
}

export const useAnalystDirectoryStore = create<AnalystDirectoryState>((set, get) => ({
  tenantId: null,
  userId: null,
  workspace: defaultAnalystWorkspace(),
  hydrated: false,

  hydrate: (tenantId, userId) => {
    const workspace = loadAnalystWorkspace(tenantId, userId);
    set({ tenantId, userId, workspace, hydrated: true });
  },

  setSelected: (id) => {
    if (!id) {
      const workspace = { ...get().workspace, selectedId: null };
      persist(get, workspace);
      set({ workspace });
      return;
    }
    const workspace = openAnalystTab(get().workspace, id);
    persist(get, workspace);
    set({ workspace });
  },

  openTab: (id) => {
    const workspace = openAnalystTab(get().workspace, id);
    persist(get, workspace);
    set({ workspace });
  },

  closeTab: (id) => {
    const workspace = closeAnalystTab(get().workspace, id);
    persist(get, workspace);
    set({ workspace });
  },

  closeOtherTabs: (keepId) => {
    const workspace = closeOtherAnalystTabs(get().workspace, keepId);
    persist(get, workspace);
    set({ workspace });
  },

  rename: (nodeId, name) => {
    const workspace = renameAnalystNode(get().workspace, nodeId, name);
    persist(get, workspace);
    set({ workspace });
  },

  updateNode: (nodeId, patch) => {
    const workspace = updateAnalystNode(get().workspace, nodeId, patch);
    persist(get, workspace);
    set({ workspace });
  },

  remove: (nodeId) => {
    const workspace = deleteAnalystNode(get().workspace, nodeId);
    persist(get, workspace);
    set({ workspace });
  },

  move: (nodeId, parentId) => {
    const workspace = moveAnalystNode(get().workspace, nodeId, parentId);
    persist(get, workspace);
    set({ workspace });
  },

  createFolder: (parentId, name) => {
    const { workspace, node } = createFolderNode(get().workspace, parentId, name);
    persist(get, workspace);
    set({ workspace });
    return node.id;
  },

  createContent: (parentId, kind, name) => {
    const { workspace, node } = createContentNode(get().workspace, parentId, kind, name);
    persist(get, workspace);
    set({ workspace });
    return node.id;
  },

  addEntity: (input) => {
    let state = get();
    if (!state.hydrated && state.tenantId && state.userId) {
      state.hydrate(state.tenantId, state.userId);
      state = get();
    }
    const { workspace, node, created } = addEntityToAnalystDirectory(state.workspace, input);
    persist(get, workspace);
    set({ workspace });
    return { created, nodeId: node.id };
  },
}));

/** Ensure store is hydrated before mutating from outside /analyst. */
export function ensureAnalystDirectoryHydrated(tenantId: string, userId: string): void {
  const state = useAnalystDirectoryStore.getState();
  if (!state.hydrated || state.tenantId !== tenantId || state.userId !== userId) {
    state.hydrate(tenantId, userId);
  }
}

export function addToAnalystDirectory(
  tenantId: string,
  userId: string,
  input: AddToAnalystInput
): { created: boolean; nodeId: string } {
  ensureAnalystDirectoryHydrated(tenantId, userId);
  return useAnalystDirectoryStore.getState().addEntity(input);
}
