/**
 * Client store for the Analyst directory — hydrates/persists localStorage and
 * lets any surface call addEntity without being on /analyst.
 */

import { create } from "zustand";
import {
  addEntityToAnalystDirectory,
  analystWorkspaceStorageKey,
  closeAnalystTab,
  closeOtherAnalystTabs,
  createContentNode,
  createFolderNode,
  defaultAnalystWorkspace,
  deleteAnalystNode,
  loadAnalystWorkspace,
  moveAnalystNode,
  normalizeAnalystWorkspace,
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
  /** Surfaced when localStorage write fails or a newer tab copy was reloaded. */
  persistError: string | null;
  hydrate: (tenantId: string, userId: string) => void;
  clearPersistError: () => void;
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

let crossTabListener: ((event: StorageEvent) => void) | null = null;

function detachCrossTabListener() {
  if (typeof window === "undefined" || !crossTabListener) return;
  window.removeEventListener("storage", crossTabListener);
  crossTabListener = null;
}

/** Detach the IRE cross-tab storage listener (call on panel unmount). */
export function detachAnalystDirectoryCrossTabSync(): void {
  detachCrossTabListener();
}

function commit(
  get: () => AnalystDirectoryState,
  set: (
    partial:
      | Partial<AnalystDirectoryState>
      | ((state: AnalystDirectoryState) => Partial<AnalystDirectoryState>)
  ) => void,
  workspace: AnalystWorkspace
) {
  const { tenantId, userId } = get();
  if (!tenantId || !userId) {
    set({ workspace, persistError: null });
    return;
  }
  const result = saveAnalystWorkspace(tenantId, userId, workspace);
  if (result.ok) {
    set({ workspace: result.workspace, persistError: null });
    return;
  }
  if (result.reason === "stale") {
    set({
      workspace: loadAnalystWorkspace(tenantId, userId),
      persistError: "Another tab updated IRE — showing the latest saved copy.",
    });
    return;
  }
  if (result.reason === "quota") {
    set({
      workspace,
      persistError: "Couldn’t save IRE — browser storage is full or unavailable.",
    });
    return;
  }
  set({ workspace });
}

export const useAnalystDirectoryStore = create<AnalystDirectoryState>((set, get) => ({
  tenantId: null,
  userId: null,
  workspace: defaultAnalystWorkspace(),
  hydrated: false,
  persistError: null,

  clearPersistError: () => set({ persistError: null }),

  hydrate: (tenantId, userId) => {
    const workspace = loadAnalystWorkspace(tenantId, userId);
    detachCrossTabListener();
    if (typeof window !== "undefined") {
      const key = analystWorkspaceStorageKey(tenantId, userId);
      crossTabListener = (event: StorageEvent) => {
        if (event.storageArea && event.storageArea !== localStorage) return;
        if (event.key !== key || event.newValue == null) return;
        const state = get();
        if (state.tenantId !== tenantId || state.userId !== userId) return;
        try {
          const incoming = normalizeAnalystWorkspace(JSON.parse(event.newValue) as unknown);
          const currentAt = Date.parse(state.workspace.updatedAt);
          const incomingAt = Date.parse(incoming.updatedAt);
          if (Number.isFinite(incomingAt) && Number.isFinite(currentAt) && incomingAt <= currentAt) {
            return;
          }
          set({
            workspace: incoming,
            persistError: null,
          });
        } catch {
          /* ignore malformed cross-tab payloads */
        }
      };
      window.addEventListener("storage", crossTabListener);
    }
    set({ tenantId, userId, workspace, hydrated: true, persistError: null });
  },

  setSelected: (id) => {
    if (!id) {
      commit(get, set, { ...get().workspace, selectedId: null });
      return;
    }
    commit(get, set, openAnalystTab(get().workspace, id));
  },

  openTab: (id) => {
    commit(get, set, openAnalystTab(get().workspace, id));
  },

  closeTab: (id) => {
    commit(get, set, closeAnalystTab(get().workspace, id));
  },

  closeOtherTabs: (keepId) => {
    commit(get, set, closeOtherAnalystTabs(get().workspace, keepId));
  },

  rename: (nodeId, name) => {
    commit(get, set, renameAnalystNode(get().workspace, nodeId, name));
  },

  updateNode: (nodeId, patch) => {
    commit(get, set, updateAnalystNode(get().workspace, nodeId, patch));
  },

  remove: (nodeId) => {
    commit(get, set, deleteAnalystNode(get().workspace, nodeId));
  },

  move: (nodeId, parentId) => {
    commit(get, set, moveAnalystNode(get().workspace, nodeId, parentId));
  },

  createFolder: (parentId, name) => {
    const { workspace, node } = createFolderNode(get().workspace, parentId, name);
    commit(get, set, workspace);
    return node.id;
  },

  createContent: (parentId, kind, name) => {
    const { workspace, node } = createContentNode(get().workspace, parentId, kind, name);
    commit(get, set, workspace);
    return node.id;
  },

  addEntity: (input) => {
    let state = get();
    if (!state.hydrated && state.tenantId && state.userId) {
      state.hydrate(state.tenantId, state.userId);
      state = get();
    }
    const { workspace, node, created } = addEntityToAnalystDirectory(state.workspace, input);
    commit(get, set, workspace);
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
