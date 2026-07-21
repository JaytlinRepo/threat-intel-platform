import { ENTITY_OVERLAY_LABEL } from "@/lib/entity-overlay-paths";
import type { EntityKind } from "@/lib/entity-overlay-paths";
import {
  indicatorIdFromSearchParams,
  indicatorTabFromSearchParams,
} from "@/lib/entity-overlay-url";
import { WORKBENCH_TABS } from "@/lib/workbench-tabs";
import { indicatorTabLabel, type IndicatorTab } from "@/lib/indicator-detail-tabs";
import {
  resolveCaseMaterial,
  resolveFocusMaterial,
  type AgentContextMaterial,
  type AgentFocusMaterial,
} from "./context-material";
import type { AgentContextEntity, AgentPageContext } from "./types";
import { BRAND_NAME } from "@/lib/brand";
import { isLookupPath } from "@/lib/lookup-product";
import { isEnterpriseLookupPath } from "@/lib/enterprise-lookup/paths";

const DASHBOARD_VIEW_LABEL: Record<string, string> = {
  live: "Live activity",
  patterns: "Patterns this week",
  trends: "Trends (30 / 90 days)",
};

const INTELLIGENCE_TAB_LABEL: Record<string, string> = {
  "threat-groups": "Threat actors",
  vulnerabilities: "Vulnerabilities",
  clusters: "Clusters",
  sources: "Sources",
  requirements: "Intelligence requirements",
  graph: "Graph view",
};

function surfaceFromPath(pathname: string): string {
  if (isLookupPath(pathname)) return "analyst_ide";
  if (isEnterpriseLookupPath(pathname)) return "enterprise_lookup";
  if (pathname.startsWith("/workbench")) return "workbench";
  if (pathname.startsWith("/intelligence")) return "intelligence";
  if (pathname.startsWith("/dashboards")) return "dashboards";
  if (pathname.startsWith("/ire") || pathname.startsWith("/analyst")) return "ire";
  if (pathname.startsWith("/profile")) return "profile";
  if (pathname.startsWith("/ops")) return "ops";
  return "app";
}

function workbenchTabFromPath(pathname: string): string | undefined {
  const parts = pathname.split("/").filter(Boolean);
  if (parts[0] !== "workbench") return undefined;
  return parts[1] ?? "indicators";
}

function workbenchTabLabel(tab: string | undefined): string | undefined {
  if (!tab) return undefined;
  const href = `/workbench/${tab}` as const;
  return WORKBENCH_TABS.find((t) => t.href === href)?.label ?? tab;
}

function intelligenceTabFromPath(pathname: string): string | undefined {
  if (!pathname.startsWith("/intelligence")) return undefined;
  const parts = pathname.split("/").filter(Boolean);
  return parts[1];
}

function dashboardViewFromParams(searchParams: URLSearchParams): string | undefined {
  const raw = searchParams.get("view");
  if (!raw) return undefined;
  if (raw === "7d") return "patterns";
  if (raw === "30d") return "trends";
  if (raw === "24h") return "live";
  return raw;
}

function buildLocationLabel(input: {
  surface: string;
  pathname: string;
  workbenchTab?: string;
  dashboardView?: string;
  intelligenceTab?: string;
}): string {
  if (input.surface === "dashboards") {
    const lens = input.dashboardView
      ? DASHBOARD_VIEW_LABEL[input.dashboardView] ?? input.dashboardView
      : DASHBOARD_VIEW_LABEL.live;
    return `Dashboards · ${lens}`;
  }
  if (input.surface === "intelligence") {
    const tab = input.intelligenceTab
      ? INTELLIGENCE_TAB_LABEL[input.intelligenceTab] ?? input.intelligenceTab
      : "Intelligence";
    return `Intelligence · ${tab}`;
  }
  if (input.surface === "workbench") {
    const tab = workbenchTabLabel(input.workbenchTab) ?? "Workbench";
    return `Workbench · ${tab}`;
  }
  if (input.surface === "ire") return "IRE · Individual Research Environment";
  if (input.surface === "profile") {
    if (input.pathname.includes("submit-indicator")) return "Submit indicator";
    return "Profile & settings";
  }
  if (input.surface === "ops") return "Operations";
  if (input.surface === "enterprise_lookup") return "Lookup · Personal research";
  if (input.surface === "analyst_ide") {
    if (input.pathname.includes("/compare")) return "Compare";
    if (input.pathname.includes("/bulk")) return "Bulk lookup";
    if (input.pathname.includes("/account")) return "Account";
    return "Lookup";
  }
  return BRAND_NAME;
}

function buildNarrative(input: {
  locationLabel: string;
  workbenchQuery?: string;
  focusMaterial?: AgentFocusMaterial;
  caseMaterial?: AgentFocusMaterial;
  indicatorTab?: IndicatorTab;
  overlayDepth: number;
}): string {
  const parts: string[] = [`You're on **${input.locationLabel}**`];

  const working = input.focusMaterial ?? input.caseMaterial;
  if (working) {
    parts.push(`looking at ${working.referAs.replace(/\*\*/g, "")}`);
    if (input.indicatorTab) {
      parts.push(`(${indicatorTabLabel(input.indicatorTab)} tab)`);
    }
    if (working.detail) {
      parts.push(`— ${working.detail}`);
    }
  }

  if (input.workbenchQuery) {
    parts.push(`filtering on "${input.workbenchQuery}"`);
  }

  if (input.overlayDepth > 1) {
    parts.push(`(${input.overlayDepth} overlays deep)`);
  }

  return `${parts.join(", ")}.`;
}

export function buildAgentPageContext(input: {
  pathname: string;
  searchParams: URLSearchParams;
  overlayStack?: AgentContextEntity[];
  material?: AgentContextMaterial;
  desktopResearchMaterial?: string | null;
}): AgentPageContext {
  const overlayStack = input.overlayStack ?? [];
  const material = input.material;
  const surface = surfaceFromPath(input.pathname);
  const workbenchTab = workbenchTabFromPath(input.pathname);
  const workbenchQuery = input.searchParams.get("q")?.trim() || undefined;
  const dashboardView = dashboardViewFromParams(input.searchParams);
  const intelligenceTab = intelligenceTabFromPath(input.pathname);
  const indicatorTab = indicatorTabFromSearchParams(input.searchParams) ?? undefined;

  const routeIndicatorMatch = input.pathname.match(/\/workbench\/indicators\/([^/]+)/);
  const routeIndicatorId = routeIndicatorMatch?.[1];
  const routeThreatGroupMatch = input.pathname.match(/\/intelligence\/threat-groups\/([^/]+)/);
  const routeThreatGroupId = routeThreatGroupMatch?.[1];
  const routeCaseMatch = input.pathname.match(/\/workbench\/cases\/([^/]+)/);
  const routeCaseId =
    (input.pathname === "/workbench/cases"
      ? input.searchParams.get("selected")?.trim()
      : undefined) ??
    routeCaseMatch?.[1];
  const routeClusterMatch = input.pathname.match(/\/intelligence\/clusters\/([^/]+)/);
  const routeClusterId = routeClusterMatch?.[1];
  const routeVulnerabilityMatch = input.pathname.match(/\/intelligence\/vulnerabilities\/([^/]+)/);
  const routeVulnerabilityId = routeVulnerabilityMatch?.[1];

  const urlIndicatorId = indicatorIdFromSearchParams(input.searchParams, input.pathname);

  let focus: AgentContextEntity | undefined;
  if (overlayStack.length > 0) {
    focus = overlayStack[overlayStack.length - 1];
  } else if (routeIndicatorId) {
    focus = { kind: "indicator", id: routeIndicatorId };
  } else if (urlIndicatorId) {
    focus = { kind: "indicator", id: urlIndicatorId };
  } else if (routeVulnerabilityId) {
    focus = { kind: "vulnerability", id: routeVulnerabilityId };
  } else if (routeThreatGroupId) {
    focus = { kind: "threat_group", id: routeThreatGroupId };
  } else if (routeClusterId) {
    focus = { kind: "cluster", id: routeClusterId };
  }

  const focusMaterial =
    focus && material ? resolveFocusMaterial(focus, material) : undefined;
  const caseMaterial =
    routeCaseId && material ? resolveCaseMaterial(routeCaseId, material) : undefined;
  const caseRecord = routeCaseId
    ? material?.cases.find((record) => record.id === routeCaseId)
    : undefined;
  const caseIndicatorIds = caseRecord?.indicatorIds;

  const locationLabel = buildLocationLabel({
    surface,
    pathname: input.pathname,
    workbenchTab,
    dashboardView,
    intelligenceTab,
  });

  const narrative = buildNarrative({
    locationLabel,
    workbenchQuery,
    focusMaterial,
    caseMaterial,
    indicatorTab,
    overlayDepth: overlayStack.length,
  });

  const summaryParts: string[] = [locationLabel];
  if (workbenchQuery) summaryParts.push(`query "${workbenchQuery}"`);
  const working = focusMaterial ?? caseMaterial;
  if (working) summaryParts.push(working.headline.replace(/\*\*/g, ""));
  if (indicatorTab) summaryParts.push(`${indicatorTabLabel(indicatorTab)} tab`);
  if (overlayStack.length > 1) summaryParts.push(`${overlayStack.length} overlays`);
  if (input.desktopResearchMaterial) summaryParts.push("desktop research tab");

  const desktopNote = input.desktopResearchMaterial
    ? ` Desktop research browser is sharing a tab with the agent.`
    : "";

  return {
    pathname: input.pathname,
    surface,
    locationLabel,
    narrative: `${narrative}${desktopNote}`,
    workbenchTab,
    workbenchQuery,
    dashboardView,
    intelligenceTab,
    indicatorTab,
    routeIndicatorId,
    routeThreatGroupId,
    routeCaseId,
    routeClusterId,
    overlayStack,
    focus,
    focusMaterial,
    caseMaterial,
    caseIndicatorIds,
    desktopResearchMaterial: input.desktopResearchMaterial?.trim() || undefined,
    summary: summaryParts.join(" · "),
  };
}

export function entityLabel(kind: EntityKind): string {
  return ENTITY_OVERLAY_LABEL[kind];
}

/** Short phrase grounding a reply in what the analyst is viewing. */
export function contextGrounding(ctx: AgentPageContext): string | null {
  const working = ctx.focusMaterial ?? ctx.caseMaterial;
  if (working) {
    const tab = ctx.indicatorTab
      ? ` on the ${indicatorTabLabel(ctx.indicatorTab)} tab`
      : "";
    return `Looking at ${working.referAs}${tab}.`;
  }
  if (ctx.workbenchQuery) {
    return `On ${ctx.locationLabel} with filter "${ctx.workbenchQuery}".`;
  }
  return `On ${ctx.locationLabel}.`;
}
