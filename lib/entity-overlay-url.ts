import type { IndicatorTab } from "./indicator-detail-tabs";
import { parseIndicatorTab } from "./indicator-detail-tabs";

export const OVERLAY_INDICATOR_QUERY_PARAM = "indicator";

/** Active tab inside the indicator overlay (overview, reports, intelligence, …). */
export const OVERLAY_INDICATOR_TAB_PARAM = "indicatorTab";

/** Legacy param on /workbench/indicators back links — migrated to `indicator`. */
export const LEGACY_INDICATOR_SELECTED_PARAM = "selected";

export const WORKBENCH_INDICATORS_PATH = "/workbench/indicators";

export function indicatorIdFromSearchParams(
  searchParams: URLSearchParams,
  pathname: string
): string | null {
  const fromIndicator = searchParams.get(OVERLAY_INDICATOR_QUERY_PARAM);
  if (fromIndicator) return fromIndicator;
  if (pathname === WORKBENCH_INDICATORS_PATH) {
    return searchParams.get(LEGACY_INDICATOR_SELECTED_PARAM);
  }
  return null;
}

export function indicatorTabFromSearchParams(
  searchParams: URLSearchParams
): IndicatorTab | null {
  return parseIndicatorTab(searchParams.get(OVERLAY_INDICATOR_TAB_PARAM));
}

export function usesLegacyIndicatorSelectedParam(
  searchParams: URLSearchParams,
  pathname: string
): boolean {
  return (
    pathname === WORKBENCH_INDICATORS_PATH &&
    !searchParams.get(OVERLAY_INDICATOR_QUERY_PARAM) &&
    Boolean(searchParams.get(LEGACY_INDICATOR_SELECTED_PARAM))
  );
}

export function applyIndicatorOverlayToSearchParams(
  searchParams: URLSearchParams,
  indicatorId: string | null,
  pathname: string,
  options?: { tab?: IndicatorTab | null }
): URLSearchParams {
  const next = new URLSearchParams(searchParams.toString());
  next.delete(OVERLAY_INDICATOR_QUERY_PARAM);
  next.delete(OVERLAY_INDICATOR_TAB_PARAM);
  if (pathname === WORKBENCH_INDICATORS_PATH) {
    next.delete(LEGACY_INDICATOR_SELECTED_PARAM);
  }
  if (indicatorId) {
    next.set(OVERLAY_INDICATOR_QUERY_PARAM, indicatorId);
    if (options?.tab) {
      next.set(OVERLAY_INDICATOR_TAB_PARAM, options.tab);
    }
  }
  return next;
}

export function overlayIndicatorHref(
  pathname: string,
  searchParams: URLSearchParams,
  indicatorId: string,
  options?: { tab?: IndicatorTab }
): string {
  const next = applyIndicatorOverlayToSearchParams(searchParams, indicatorId, pathname, {
    tab: options?.tab ?? null,
  });
  const qs = next.toString();
  return qs ? `${pathname}?${qs}` : pathname;
}
