/** Shared type + chrome tokens for app surfaces (Lookup, Workbench, Intelligence, Dashboards, Profile). */

/** Compact meta labels — facets, panel eyebrows, queue captions */
export const APP_META_LABEL =
  "text-[11px] uppercase tracking-[0.14em] text-foreground/50";

/** Section / chart eyebrows (slightly stronger than APP_META_LABEL) */
export const DASHBOARD_EYEBROW =
  "text-[11px] uppercase tracking-[0.14em] text-foreground/55";

/** Area page title (Workbench, Intelligence, Dashboards, Lookup, Profile) */
export const APP_AREA_TITLE =
  "text-[15px] font-medium tracking-tight text-foreground";

/** @deprecated Use APP_AREA_TITLE — kept as alias for older imports */
export const APP_PAGE_TITLE = APP_AREA_TITLE;

/** Section titles inside an area (list headers, queue headers) */
export const APP_SECTION_TITLE =
  "text-[15px] font-medium tracking-tight text-foreground";

/** Standard vertical rhythm for top-level app areas */
export const APP_AREA_SHELL = "w-full min-w-0 space-y-3 md:-mt-2";

/** Sub-nav tab strip shared by Workbench, Intelligence, Dashboards */
export const APP_SUBNAV = "flex flex-wrap items-stretch gap-0.5";

export const APP_SUBNAV_TAB =
  "relative flex min-h-[2.25rem] items-center rounded-md px-3 py-1.5 text-[13px] transition-colors";

/** Active tab — Landing/Lookup magenta→cyan wash, dialed for work chrome */
export const APP_SUBNAV_TAB_ACTIVE =
  "bg-gradient-to-b from-[hsl(var(--brand-magenta)/0.12)] to-[hsl(var(--brand-cyan)/0.06)] text-foreground font-medium ring-1 ring-inset ring-foreground/[0.06]";

export const APP_SUBNAV_TAB_IDLE =
  "text-foreground/70 hover:bg-foreground/[0.04] hover:text-foreground";

/** Supporting sentences under section titles */
export const DASHBOARD_LEAD = "text-[14px] leading-relaxed text-foreground/82";

/** Secondary metadata — timestamps, hints, legend notes */
export const DASHBOARD_META = "text-[13px] text-foreground/70";

/** Compact captions — tooltip headers, axis hints */
export const DASHBOARD_CAPTION =
  "text-[11px] uppercase tracking-[0.12em] text-foreground/55";

/** Tab primary label (dashboards Now / This week / Trends) */
export const DASHBOARD_TAB_LABEL = "text-[13px] font-medium";

/** Tab time-range sublabel */
export const DASHBOARD_TAB_SUB =
  "text-[11px] uppercase tracking-[0.1em] text-foreground/65";

/** @deprecated Prefer SegmentedControl for toggles; soft-tabs for nav (decisions §38). */
export const APP_SEGMENT_GROUP =
  "inline-flex items-center rounded-md border border-foreground/12 bg-transparent p-0.5";

/** @deprecated Prefer SegmentedControl / soft-tabs (decisions §38). */
export const APP_SEGMENT_ITEM =
  "rounded-sm px-3 py-1 text-[13px] transition-colors";

/** @deprecated Prefer SegmentedControl / soft-tabs (decisions §38). */
export const APP_SEGMENT_ITEM_ACTIVE =
  "bg-foreground/[0.08] dark:bg-black/30 font-medium text-foreground";

/** @deprecated Prefer SegmentedControl / soft-tabs (decisions §38). */
export const APP_SEGMENT_ITEM_IDLE =
  "text-foreground/70 hover:text-foreground";

/** Bordered filter chip (kind filters, activity facets) */
export const APP_FILTER_CHIP =
  "inline-flex items-center rounded-md border px-2.5 py-1 text-[13px] transition-colors";

export const APP_FILTER_CHIP_ACTIVE =
  "border-foreground/40 bg-foreground/[0.05] dark:bg-black/30 text-foreground";

export const APP_FILTER_CHIP_IDLE =
  "border-foreground/10 text-foreground/70 hover:border-foreground/20";
