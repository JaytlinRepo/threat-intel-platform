import type { EntityKind } from "@/lib/entity-overlay-paths";
import { entityHref } from "@/lib/entity-overlay-paths";
import { isEntityNavigationPayload } from "@/lib/agent/navigation";
import type { CaseTemplateKind } from "@/lib/types";
import type { AgentProposedAction } from "./types";

export interface AgentActionExecutor {
  navigate: (href: string) => void;
  openEntity: (kind: EntityKind, id: string, options?: { tab?: string }) => void;
  runWorkbenchSearch: (query: string, tab?: string) => void;
  createCase?: (templateKind: CaseTemplateKind, indicatorIds?: string[]) => string | null;
  enrichIndicator?: (indicatorId: string) => Promise<{ ok: boolean; message: string }>;
  generateIndicatorReport?: (indicatorId: string) => { ok: boolean; message: string };
}

export async function executeAgentAction(
  action: AgentProposedAction,
  exec: AgentActionExecutor
): Promise<{ ok: boolean; message: string }> {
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
      const tab = action.payload.tab;
      exec.openEntity(kind, id, tab ? { tab } : undefined);
      return {
        ok: true,
        message: tab
          ? `Opened ${kind} ${id} on the ${tab} tab.`
          : `Opened ${kind} ${id}.`,
      };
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
      if (exec.generateIndicatorReport) {
        return exec.generateIndicatorReport(indicatorId);
      }
      exec.openEntity("indicator", indicatorId, { tab: "reports" });
      return {
        ok: true,
        message: `Opened ${indicatorId} on the reports tab.`,
      };
    }
    case "create_case": {
      const templateKind = action.payload.templateKind as CaseTemplateKind;
      if (!templateKind || !exec.createCase) {
        return { ok: false, message: "Case creation is not available." };
      }
      const indicatorIds = action.payload.indicatorId ? [action.payload.indicatorId] : undefined;
      const caseId = exec.createCase(templateKind, indicatorIds);
      if (!caseId) return { ok: false, message: "Could not create case." };
      return { ok: true, message: `Created case ${caseId}.` };
    }
    case "submit_indicator": {
      const type = action.payload.type;
      const value = action.payload.value;
      if (!type || !value) {
        exec.navigate("/profile/submit-indicator");
        return { ok: true, message: "Opened indicator submission." };
      }
      const sp = new URLSearchParams({ type, value });
      exec.navigate(`/profile/submit-indicator?${sp.toString()}`);
      return { ok: true, message: `Opened submission for ${value}.` };
    }
    case "enrich_indicator": {
      const indicatorId = action.payload.indicatorId;
      if (!indicatorId) return { ok: false, message: "Missing indicator." };
      if (!exec.enrichIndicator) {
        return { ok: false, message: "Enrichment is not wired in this session." };
      }
      return exec.enrichIndicator(indicatorId);
    }
    case "update_indicator_tags":
      return { ok: false, message: "Tag edits are not wired in this prototype yet." };
    default:
      return { ok: false, message: "Unknown action." };
  }
}
