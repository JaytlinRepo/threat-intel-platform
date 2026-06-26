export const OVERLAY_INDICATOR_QUERY_PARAM = "indicator";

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
  pathname: string
): URLSearchParams {
  const next = new URLSearchParams(searchParams.toString());
  next.delete(OVERLAY_INDICATOR_QUERY_PARAM);
  if (pathname === WORKBENCH_INDICATORS_PATH) {
    next.delete(LEGACY_INDICATOR_SELECTED_PARAM);
  }
  if (indicatorId) {
    next.set(OVERLAY_INDICATOR_QUERY_PARAM, indicatorId);
  }
  return next;
}

export function overlayIndicatorHref(
  pathname: string,
  searchParams: URLSearchParams,
  indicatorId: string
): string {
  const next = applyIndicatorOverlayToSearchParams(searchParams, indicatorId, pathname);
  const qs = next.toString();
  return qs ? `${pathname}?${qs}` : pathname;
}
