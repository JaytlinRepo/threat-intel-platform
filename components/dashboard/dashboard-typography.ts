/** Readability-first type scales for dashboard surfaces (WCAG-friendly on dark bg). */

/** Section eyebrows — area labels, chart titles, column headers */
export const DASHBOARD_EYEBROW =
  "text-[12px] uppercase tracking-[0.18em] text-foreground/70";

/** Page title under an area eyebrow (Dashboards, Workbench, Intelligence, Profile) */
export const APP_PAGE_TITLE =
  "mt-1 text-[24px] font-medium tracking-tight text-foreground";

/** Standard vertical rhythm for top-level app areas */
export const APP_AREA_SHELL = "w-full min-w-0 space-y-8";

/** Sub-nav tab strip shared by Dashboards, Workbench, Intelligence */
export const APP_SUBNAV =
  "flex flex-wrap items-stretch gap-0.5 border-b border-white/[0.12] -mb-px";

export const APP_SUBNAV_TAB =
  "relative -mb-px flex min-h-[2.75rem] items-center border-b-2 px-4 py-3 text-[15px] transition-colors";

/** Supporting sentences under section titles */
export const DASHBOARD_LEAD = "text-[14px] leading-relaxed text-foreground/82";

/** Secondary metadata — timestamps, hints, legend notes */
export const DASHBOARD_META = "text-[13px] text-foreground/75";

/** Compact captions — tooltip headers, axis hints */
export const DASHBOARD_CAPTION =
  "text-[12px] uppercase tracking-[0.12em] text-foreground/72";

/** Tab primary label */
export const DASHBOARD_TAB_LABEL = "text-[15px] font-medium";

/** Tab time-range sublabel */
export const DASHBOARD_TAB_SUB =
  "text-[12px] uppercase tracking-[0.1em] text-foreground/72";
