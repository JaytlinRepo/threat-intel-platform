// Threat-to-asset correlation — Layer 1 org context for decision recommendations.

import type { Indicator, IndicatorOrgContext, TenantAsset } from "./types";

function haystackFor(indicator: Indicator): string {
  return [
    indicator.value,
    indicator.type,
    indicator.activityClass,
    ...indicator.tags,
    indicator.description ?? "",
  ]
    .join(" ")
    .toLowerCase();
}

function valueMatchesKey(indicator: Indicator, key: string): boolean {
  const k = key.toLowerCase();
  const value = indicator.value.toLowerCase();
  if (value === k || value.includes(k)) return true;
  if (indicator.type === "url" && value.includes(k)) return true;
  return false;
}

export function correlateIndicatorToAssets(
  indicator: Indicator,
  assets: TenantAsset[]
): IndicatorOrgContext {
  const haystack = haystackFor(indicator);
  const matched: IndicatorOrgContext["matchedAssets"] = [];
  const matchedIds = new Set<string>();

  function addMatch(asset: TenantAsset, matchReason: string) {
    if (matchedIds.has(asset.id)) return;
    matchedIds.add(asset.id);
    matched.push({ asset, matchReason });
  }

  for (const asset of assets) {
    for (const key of asset.matchKeys) {
      const k = key.toLowerCase();
      if (haystack.includes(k) || valueMatchesKey(indicator, key)) {
        addMatch(
          asset,
          key.includes(".")
            ? `Indicator overlaps hostname or dependency "${key}"`
            : `Activity or tags align with "${key}" in asset inventory`
        );
        break;
      }
    }
  }

  if (
    indicator.internalObservation &&
    indicator.activityClass === "c2" &&
    !matchedIds.has("asset_finance_vlan")
  ) {
    const finance = assets.find((a) => a.id === "asset_finance_vlan");
    if (finance) {
      addMatch(finance, "EDR telemetry observed beaconing from finance VLAN hosts");
    }
  }

  if (
    indicator.isMassScanner &&
    indicator.internalObservation &&
    !matchedIds.has("asset_perimeter")
  ) {
    const perimeter = assets.find((a) => a.id === "asset_perimeter");
    if (perimeter) {
      addMatch(perimeter, "High-volume scanner encounters on internet-facing perimeter");
    }
  }

  const internetFacing = matched.filter((m) => m.asset.exposure === "internet");
  const criticalServiceHit = matched.some((m) => m.asset.criticality === "critical");

  let exposureSummary: string;
  if (matched.length === 0) {
    exposureSummary = "No mapped business dependency in tenant asset inventory";
  } else if (criticalServiceHit && internetFacing.length > 0) {
    exposureSummary = `${internetFacing.length} internet-facing asset(s), including critical business services`;
  } else {
    exposureSummary = `${matched.length} mapped asset(s) in tenant inventory`;
  }

  return { matchedAssets: matched, exposureSummary, criticalServiceHit };
}
