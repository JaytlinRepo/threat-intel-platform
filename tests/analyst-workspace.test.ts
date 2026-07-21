import { describe, expect, it } from "vitest";
import {
  addEntityToAnalystDirectory,
  closeAnalystTab,
  createFolderNode,
  defaultAnalystWorkspace,
  loadAnalystWorkspace,
  normalizeAnalystWorkspace,
  openAnalystTab,
  renameAnalystNode,
  saveAnalystWorkspace,
} from "@/lib/analyst-workspace";

describe("analyst workspace directory", () => {
  it("defaults to Inbox + Investigations", () => {
    const workspace = defaultAnalystWorkspace();
    expect(workspace.version).toBe(2);
    expect(workspace.nodes.some((n) => n.id === "folder_inbox")).toBe(true);
    expect(workspace.nodes.some((n) => n.id === "folder_investigations")).toBe(true);
    expect(workspace.openTabIds.length).toBeGreaterThan(0);
  });

  it("adds entity shortcuts to Inbox idempotently", () => {
    let workspace = defaultAnalystWorkspace();
    const first = addEntityToAnalystDirectory(workspace, {
      entityKind: "indicator",
      entityId: "ind_1",
      label: "1.2.3.4",
    });
    expect(first.created).toBe(true);
    workspace = first.workspace;
    const second = addEntityToAnalystDirectory(workspace, {
      entityKind: "indicator",
      entityId: "ind_1",
      label: "1.2.3.4",
    });
    expect(second.created).toBe(false);
    expect(second.workspace.nodes.filter((n) => n.kind === "entity")).toHaveLength(1);
  });

  it("renames nodes", () => {
    const workspace = defaultAnalystWorkspace();
    const folder = createFolderNode(workspace, null, "Ops");
    const renamed = renameAnalystNode(folder.workspace, folder.node.id, "Operations");
    expect(renamed.nodes.find((n) => n.id === folder.node.id)?.name).toBe("Operations");
  });

  it("migrates v1 blocks into the directory", () => {
    const migrated = normalizeAnalystWorkspace({
      version: 1,
      title: "Old",
      blocks: [
        {
          id: "ab_note",
          kind: "note",
          title: "Notes",
          body: "hello",
        },
        {
          id: "ab_pins",
          kind: "pinned_indicators",
          title: "Pins",
          indicatorIds: ["ind_a", "ind_b"],
        },
      ],
    });
    expect(migrated.version).toBe(2);
    expect(migrated.nodes.some((n) => n.kind === "note" && n.name === "Notes")).toBe(true);
    expect(migrated.nodes.filter((n) => n.kind === "entity")).toHaveLength(2);
  });

  it("opens and closes editor tabs", () => {
    let workspace = defaultAnalystWorkspace();
    const noteId = workspace.nodes.find((n) => n.kind === "note")!.id;
    const folder = createFolderNode(workspace, null, "Ops");
    workspace = folder.workspace;
    expect(workspace.openTabIds).toContain(folder.node.id);
    workspace = openAnalystTab(workspace, noteId);
    expect(workspace.openTabIds).toEqual(expect.arrayContaining([noteId, folder.node.id]));
    workspace = closeAnalystTab(workspace, folder.node.id);
    expect(workspace.openTabIds).not.toContain(folder.node.id);
    expect(workspace.selectedId).toBe(noteId);
  });
});

describe("analyst workspace persistence", () => {
  const tenantId = "tenant_test";
  const userId = "user_test";

  function installLocalStorage() {
    const store = new Map<string, string>();
    const localStorage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
      removeItem: (key: string) => {
        store.delete(key);
      },
      clear: () => store.clear(),
      get length() {
        return store.size;
      },
      key: (index: number) => [...store.keys()][index] ?? null,
    };
    Object.defineProperty(globalThis, "window", {
      value: { localStorage },
      configurable: true,
    });
    Object.defineProperty(globalThis, "localStorage", {
      value: localStorage,
      configurable: true,
    });
    return store;
  }

  it("refuses to overwrite a newer blob from another tab", () => {
    installLocalStorage();
    const older = defaultAnalystWorkspace();
    older.updatedAt = "2026-01-01T00:00:00.000Z";
    const newer = {
      ...defaultAnalystWorkspace(),
      updatedAt: "2026-06-01T00:00:00.000Z",
      title: "From other tab",
    };
    const first = saveAnalystWorkspace(tenantId, userId, newer);
    expect(first.ok).toBe(true);
    const second = saveAnalystWorkspace(tenantId, userId, older);
    expect(second.ok).toBe(false);
    if (!second.ok) expect(second.reason).toBe("stale");
    const loaded = loadAnalystWorkspace(tenantId, userId);
    expect(loaded.title).toBe("From other tab");
  });
});
