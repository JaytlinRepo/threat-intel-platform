import { ENTITY_OVERLAY_LABEL } from "@/lib/entity-overlay-paths";
import type { EntityKind } from "@/lib/entity-overlay-paths";
import { indicatorIdFromSearchParams } from "@/lib/entity-overlay-url";
import type { AgentContextEntity, AgentPageContext } from "./types";

function surfaceFromPath(pathname: string): string {
  if (pathname.startsWith("/workbench")) return "workbench";
  if (pathname.startsWith("/intelligence")) return "intelligence";
  if (pathname.startsWith("/dashboards")) return "dashboards";
  if (pathname.startsWith("/profile")) return "profile";
  if (pathname.startsWith("/ops")) return "ops";
  return "app";
}

function workbenchTabFromPath(pathname: string): string | undefined {
  const parts = pathname.split("/").filter(Boolean);
  if (parts[0] !== "workbench") return undefined;
  return parts[1] ?? "indicators";
}

export function buildAgentPageContext(input: {
  pathname: string;
  searchParams: URLSearchParams;
  overlayStack?: AgentContextEntity[];
}): AgentPageContext {
  const overlayStack = input.overlayStack ?? [];
  const surface = surfaceFromPath(input.pathname);
  const workbenchTab = workbenchTabFromPath(input.pathname);
  const workbenchQuery = input.searchParams.get("q")?.trim() || undefined;

  const routeIndicatorMatch = input.pathname.match(/\/workbench\/indicators\/([^/]+)/);
  const routeIndicatorId = routeIndicatorMatch?.[1];
  const routeThreatGroupMatch = input.pathname.match(/\/intelligence\/threat-groups\/([^/]+)/);
  const routeThreatGroupId = routeThreatGroupMatch?.[1];
  const routeCaseMatch = input.pathname.match(/\/workbench\/cases\/([^/]+)/);
  const routeCaseId = routeCaseMatch?.[1];

  const urlIndicatorId = indicatorIdFromSearchParams(input.searchParams, input.pathname);

  let focus: AgentContextEntity | undefined;
  if (overlayStack.length > 0) {
    focus = overlayStack[overlayStack.length - 1];
  } else if (routeIndicatorId) {
    focus = { kind: "indicator", id: routeIndicatorId };
  } else if (urlIndicatorId) {
    focus = { kind: "indicator", id: urlIndicatorId };
  } else if (routeThreatGroupId) {
    focus = { kind: "threat_group", id: routeThreatGroupId };
  }

  const parts: string[] = [surface];
  if (workbenchTab) parts.push(workbenchTab);
  if (workbenchQuery) parts.push(`query "${workbenchQuery}"`);
  if (focus) {
    parts.push(`${ENTITY_OVERLAY_LABEL[focus.kind].toLowerCase()} ${focus.id}`);
  }
  if (overlayStack.length > 1) {
    parts.push(`${overlayStack.length} overlay levels`);
  }
  if (routeCaseId) parts.push(`case ${routeCaseId}`);

  return {
    pathname: input.pathname,
    surface,
    workbenchTab,
    workbenchQuery,
    routeIndicatorId,
    routeThreatGroupId,
    routeCaseId,
    overlayStack,
    focus,
    summary: parts.join(" · "),
  };
}

export function entityLabel(kind: EntityKind): string {
  return ENTITY_OVERLAY_LABEL[kind];
}
