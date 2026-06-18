// Client-safe context bundle for workbench copilot.

import { computeClusters } from "./clusters";
import type { WorkbenchEntityTab } from "./workbench-tabs";
import type {
  Campaign,
  Case,
  Indicator,
  PlatformEvent,
  ThreatGroup,
  Watchlist,
} from "./types";

export function buildWorkbenchCopilotSummary(
  tab: WorkbenchEntityTab | "/workbench/indicators",
  data: {
    indicators: Indicator[];
    campaigns: Campaign[];
    cases: Case[];
    events: PlatformEvent[];
    watchlists: Watchlist[];
    threatGroups: ThreatGroup[];
    clusterCount?: number;
  }
): string {
  const lines: string[] = [];

  switch (tab) {
    case "/workbench/indicators": {
      const sample = data.indicators.slice(0, 8);
      lines.push(`Total indicators in tenant: ${data.indicators.length}`);
      for (const i of sample) {
        lines.push(`- ${i.type} ${i.value} (${i.id})`);
      }
      if (data.indicators.length > sample.length) {
        lines.push(`- …and ${data.indicators.length - sample.length} more`);
      }
      break;
    }
    case "/workbench/groups": {
      const n = data.clusterCount ?? 0;
      lines.push(`Indicator groups visible: ${n}`);
      break;
    }
    case "/workbench/campaigns": {
      lines.push(`Campaigns: ${data.campaigns.length}`);
      for (const c of data.campaigns.slice(0, 5)) {
        lines.push(`- ${c.name} (${c.id})`);
      }
      break;
    }
    case "/workbench/cases": {
      lines.push(`Cases: ${data.cases.length}`);
      for (const c of data.cases.slice(0, 5)) {
        lines.push(`- ${c.title} [${c.status}, ${c.severity}]`);
      }
      break;
    }
    case "/workbench/events": {
      lines.push(`Platform events: ${data.events.length}`);
      for (const e of data.events.slice(0, 5)) {
        lines.push(`- ${e.kind} at ${e.at}`);
      }
      break;
    }
    case "/workbench/watchlists": {
      lines.push(`Watchlists: ${data.watchlists.length}`);
      for (const w of data.watchlists.slice(0, 5)) {
        lines.push(`- ${w.name}`);
      }
      break;
    }
  }

  if (data.threatGroups.length > 0) {
    lines.push(
      "",
      "Threat groups in catalog:",
      data.threatGroups
        .slice(0, 6)
        .map((g) => g.canonicalName)
        .join(", ")
    );
  }

  return lines.join("\n");
}
