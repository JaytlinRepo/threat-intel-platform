import { BRAND_PANEL_SOFT_CLASS } from "@/components/design-system/brand-surface";
import { cn } from "@/lib/utils";

/** Shared branded surface for dashboard charts, tiles, and panels. */
export const DASHBOARD_CARD_CLASS = cn(
  "overflow-hidden",
  BRAND_PANEL_SOFT_CLASS
);

const PADDING = {
  none: "",
  sm: "p-3",
  md: "p-4",
  lg: "p-6 md:p-8",
} as const;

export function dashboardCardClass(
  padding: keyof typeof PADDING = "md",
  className?: string
): string {
  return cn(DASHBOARD_CARD_CLASS, PADDING[padding], className);
}

export function DashboardCard({
  className,
  children,
  padding = "md",
}: {
  className?: string;
  children: React.ReactNode;
  padding?: keyof typeof PADDING;
}) {
  return <div className={dashboardCardClass(padding, className)}>{children}</div>;
}
