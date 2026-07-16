import { cn } from "@/lib/utils";

/** Shared transparent surface for dashboard charts, tiles, and panels. */
export const DASHBOARD_CARD_CLASS =
  "overflow-hidden rounded-xl border border-foreground/12 bg-transparent";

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
