import type { EntityKind } from "@/lib/entity-overlay-paths";
import { entityHref } from "@/lib/entity-overlay-paths";
import { isEntityNavigationPayload } from "@/lib/agent/navigation";
import type { AgentProposedAction } from "./types";

export interface AgentActionExecutor {
  navigate: (href: string) => void;
  openEntity: (kind: EntityKind, id: string) => void;
  runWorkbenchSearch: (query: string, tab?: string) => void;
  onGenerateReport?: (indicatorId: string) => void;
}

export function executeAgentAction(
  action: AgentProposedAction,
  exec: AgentActionExecutor
): { ok: boolean; message: string } {
  switch (action.kind) {
    case "navigate": {
      const href = action.payload.href;
      if (href) {
        exec.navigate(href);
        return { ok: true, message: `Navigated to ${href}.` };
      }
      if (isEntityNavigationPayload(action.payload)) {
        exec.navigate(entityHref(action.payload.kind, action.payload.id));
        return {
          ok: true,
          message: `Navigated to ${action.payload.kind} ${action.payload.id}.`,
        };
      }
      return { ok: false, message: "Missing navigation target." };
    }
    case "open_entity": {
      const kind = action.payload.kind as EntityKind;
      const id = action.payload.id;
      if (!kind || !id) return { ok: false, message: "Missing entity." };
      exec.openEntity(kind, id);
      return { ok: true, message: `Opened ${kind} ${id}.` };
    }
    case "run_search": {
      const query = action.payload.query;
      if (!query) return { ok: false, message: "Missing search query." };
      const tab = action.payload.tab || "/workbench/indicators";
      exec.runWorkbenchSearch(query, tab);
      return { ok: true, message: `Searching ${tab.replace("/workbench/", "")} for "${query}".` };
    }
    case "generate_report": {
      const indicatorId = action.payload.indicatorId;
      if (!indicatorId) return { ok: false, message: "Missing indicator." };
      if (exec.onGenerateReport) {
        exec.onGenerateReport(indicatorId);
        return { ok: true, message: `Opened indicator ${indicatorId} for reporting.` };
      }
      exec.openEntity("indicator", indicatorId);
      return {
        ok: true,
        message: `Opened ${indicatorId} — use Report in the header to export.`,
      };
    }
    case "update_indicator_tags":
      return { ok: false, message: "Tag edits are not wired in this prototype yet." };
    default:
      return { ok: false, message: "Unknown action." };
  }
}
