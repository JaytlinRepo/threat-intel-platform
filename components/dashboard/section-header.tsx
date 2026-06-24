import { DASHBOARD_EYEBROW, DASHBOARD_LEAD } from "./dashboard-typography";

export function DashboardSectionHeader({
  title,
  subtitle,
}: {
  title: string;
  subtitle?: string;
}) {
  return (
    <div className="mb-3">
      <h2 className="text-[17px] font-medium tracking-tight text-[#D6D8D8]">{title}</h2>
      {subtitle && <p className={`mt-1 ${DASHBOARD_LEAD}`}>{subtitle}</p>}
    </div>
  );
}

export function DashboardPanelTitle({ children }: { children: React.ReactNode }) {
  return <div className={DASHBOARD_EYEBROW}>{children}</div>;
}
