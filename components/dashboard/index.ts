// Dashboard primitives shared across the analyst (24h), CTI-lead (7d), and
// executive (30/90d) views.

export { DashboardCollapsibleSection } from "./dashboard-collapsible-section";
export { StatTile, pickTrendFraming, type StatTone, type StatTileProps } from "./stat-tile";
export {
  DispositionOutcomesChart,
  type DispositionOutcomesChartProps,
  type DayOutcome,
} from "./disposition-outcomes-chart";
export { ForecastChart, type ForecastChartProps } from "./forecast-chart";
export { DailyVolumeChart, type DailyVolumeChartProps } from "./daily-volume-chart";
export { RankedBarChart, type RankedBarChartProps, type RankedBarRow } from "./ranked-bar-chart";
export { TypeMixChart, type TypeMixChartProps } from "./type-mix-chart";
export { StackedDailyChart, type StackedDailyChartProps } from "./stacked-daily-chart";
export { MultiMetricChart, type MultiMetricChartProps } from "./multi-metric-chart";
export { PeriodDeltaChart, type PeriodDeltaChartProps } from "./period-delta-chart";
export { ChartInsightStrip } from "./chart-insight-strip";
export {
  DashboardCard,
  DASHBOARD_CARD_CLASS,
  dashboardCardClass,
} from "./dashboard-card";
export {
  DashboardSectionHeader,
  DashboardPanelTitle,
} from "./section-header";
export {
  DASHBOARD_EYEBROW,
  DASHBOARD_LEAD,
  DASHBOARD_META,
  DASHBOARD_CAPTION,
  DASHBOARD_TAB_LABEL,
  DASHBOARD_TAB_SUB,
  APP_AREA_TITLE,
  APP_SECTION_TITLE,
  APP_META_LABEL,
  APP_AREA_SHELL,
  APP_SUBNAV,
  APP_SUBNAV_TAB,
  APP_SUBNAV_TAB_ACTIVE,
  APP_SUBNAV_TAB_IDLE,
} from "./dashboard-typography";
