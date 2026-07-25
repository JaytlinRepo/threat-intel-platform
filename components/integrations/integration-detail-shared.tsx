import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { SURFACE_CARD_CLASS } from "@/components/design-system";
import { TooltipInfo } from "@/components/ui/tooltip-info";
import { cn } from "@/lib/utils";

export function IntegrationsBackLink({
  href = "/profile/integrations",
  label = "Connectors",
}: {
  href?: string;
  label?: string;
}) {
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-1.5 text-[14px] text-foreground/70 hover:text-foreground"
    >
      <ArrowLeft className="h-3 w-3" />
      {label}
    </Link>
  );
}

export function IntegrationOutcomeTile({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: string;
  icon?: React.ComponentType<{ className?: string }>;
}) {
  return (
    <div className="rounded-lg border border-foreground/10 bg-foreground/[0.02] px-4 py-3">
      <div className="text-[12px] uppercase tracking-[0.14em] text-foreground/65">{label}</div>
      <div className="mt-1 flex items-center gap-1.5 font-mono text-[18px] tabular-nums text-foreground">
        {Icon && <Icon className="h-3.5 w-3.5 text-foreground/55" />}
        {value}
      </div>
    </div>
  );
}

export function IntegrationDetailField({
  label,
  value,
}: {
  label: string;
  value: React.ReactNode;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-foreground/5 pb-2">
      <dt className="text-[13px] uppercase tracking-[0.14em] text-foreground/65">{label}</dt>
      <dd className="text-[14px] text-foreground">{value}</dd>
    </div>
  );
}

export function formatIntegrationInterval(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  if (seconds < 3600) return `${Math.round(seconds / 60)} min`;
  return `${Math.round(seconds / 3600)} h`;
}

export function IntegrationMappingSection({
  title,
  description,
  mapping,
}: {
  title: string;
  description: string;
  mapping: Record<string, string>;
}) {
  if (Object.keys(mapping).length === 0) return null;
  return (
    <section className={cn(SURFACE_CARD_CLASS, "p-5")}>
      <div className="flex items-center gap-2">
        <h3 className="text-[15px] font-medium text-foreground">{title}</h3>
        <TooltipInfo>{description}</TooltipInfo>
      </div>
      <ul className="mt-4 divide-y divide-foreground/5 rounded-md border border-foreground/5">
        {Object.entries(mapping).map(([native, mapped]) => (
          <li key={native} className="flex items-center justify-between gap-3 px-3 py-2 text-[14px]">
            <span className="font-mono text-foreground/70">{native}</span>
            <span className="text-foreground/55">→</span>
            <span className="font-mono text-foreground">{mapped}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
