/**
 * Client-side IRE mutations for agent proposed actions.
 */

import {
  ensureAnalystDirectoryHydrated,
  useAnalystDirectoryStore,
} from "@/lib/analyst-directory-store";
import {
  INBOX_FOLDER_ID,
  INVESTIGATIONS_FOLDER_ID,
  type AnalystChartKind,
  type AnalystChartScope,
  type AnalystEntityKind,
  type AnalystNodeKind,
} from "@/lib/analyst-workspace";
import type { AgentProposedAction } from "@/lib/agent/types";

const PROTECTED_FOLDERS = new Set([INBOX_FOLDER_ID, INVESTIGATIONS_FOLDER_ID]);

export function executeIreAgentAction(
  action: AgentProposedAction,
  opts: {
    tenantId: string;
    userId: string;
    navigate: (href: string) => void;
    pathname?: string;
  }
): { ok: boolean; message: string } {
  ensureAnalystDirectoryHydrated(opts.tenantId, opts.userId);
  const store = useAnalystDirectoryStore.getState();

  const goIre = () => {
    if (opts.pathname !== "/ire" && !opts.pathname?.startsWith("/ire/")) {
      opts.navigate("/ire");
    }
  };

  switch (action.kind) {
    case "ire_create": {
      const kind = action.payload.kind as Exclude<AnalystNodeKind, "entity"> | undefined;
      const name = action.payload.name?.trim();
      const parentId = action.payload.parentId || INBOX_FOLDER_ID;
      if (!kind) return { ok: false, message: "Missing IRE item kind." };

      if (kind === "folder") {
        const id = store.createFolder(parentId, name || "New folder");
        goIre();
        store.setSelected(id);
        return { ok: true, message: `Created folder “${name || "New folder"}” in IRE.` };
      }

      const id = store.createContent(parentId, kind, name);
      if (kind === "note" && action.payload.body != null && action.payload.body !== "") {
        store.updateNode(id, { body: action.payload.body });
      }
      if (kind === "chart") {
        const chartKind = (action.payload.chartKind as AnalystChartKind | undefined) ?? "type_mix";
        const chartScope =
          (action.payload.chartScope as AnalystChartScope | undefined) ?? "pinned";
        store.updateNode(id, { chartKind, chartScope });
      }
      goIre();
      store.setSelected(id);
      return {
        ok: true,
        message: `Created ${kind} “${name || "Untitled"}” in IRE.`,
      };
    }
    case "ire_rename": {
      const nodeId = action.payload.nodeId;
      const name = action.payload.name?.trim();
      if (!nodeId || !name) return { ok: false, message: "Missing rename target." };
      store.rename(nodeId, name);
      goIre();
      store.setSelected(nodeId);
      return { ok: true, message: `Renamed to “${name}”.` };
    }
    case "ire_update_note": {
      const nodeId = action.payload.nodeId;
      if (!nodeId) return { ok: false, message: "Missing note." };
      const patch: { body?: string; name?: string } = {};
      if (action.payload.body != null) patch.body = action.payload.body;
      if (action.payload.name?.trim()) patch.name = action.payload.name.trim();
      store.updateNode(nodeId, patch);
      goIre();
      store.setSelected(nodeId);
      return { ok: true, message: "Updated IRE note." };
    }
    case "ire_delete": {
      const nodeId = action.payload.nodeId;
      if (!nodeId) return { ok: false, message: "Missing item to delete." };
      if (PROTECTED_FOLDERS.has(nodeId)) {
        return { ok: false, message: "Inbox and Investigations folders cannot be deleted." };
      }
      const node = store.workspace.nodes.find((row) => row.id === nodeId);
      store.remove(nodeId);
      goIre();
      return {
        ok: true,
        message: node ? `Deleted “${node.name}” from IRE.` : "Deleted item from IRE.",
      };
    }
    case "ire_add_entity": {
      const entityKind = action.payload.entityKind as AnalystEntityKind | undefined;
      const entityId = action.payload.entityId;
      const label = action.payload.label;
      if (!entityKind || !entityId || !label) {
        return { ok: false, message: "Missing entity to add." };
      }
      const result = store.addEntity({
        entityKind,
        entityId,
        label,
        parentId: action.payload.parentId || INBOX_FOLDER_ID,
      });
      goIre();
      return {
        ok: true,
        message: result.created
          ? `Added “${label}” to IRE Inbox.`
          : `“${label}” is already in IRE.`,
      };
    }
    case "ire_select": {
      const nodeId = action.payload.nodeId;
      if (!nodeId) return { ok: false, message: "Missing IRE item." };
      if (action.payload.navigate === "1") goIre();
      store.setSelected(nodeId);
      const node = store.workspace.nodes.find((row) => row.id === nodeId);
      return {
        ok: true,
        message: node ? `Opened “${node.name}” in IRE.` : "Opened item in IRE.",
      };
    }
    default:
      return { ok: false, message: "Unknown IRE action." };
  }
}
