import { cn } from "@/lib/utils";
import { SURFACE_CARD_CLASS } from "@/components/design-system";
import { TooltipInfo } from "@/components/ui/tooltip-info";

export function OpsPageHeader({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children?: React.ReactNode;
}) {
  return (
    <header className={children ? "flex flex-wrap items-start justify-between gap-4" : undefined}>
      <div className="flex items-center gap-2">
        <h2 className="text-[18px] font-medium tracking-tight text-foreground">{title}</h2>
        {description ? <TooltipInfo>{description}</TooltipInfo> : null}
      </div>
      {children}
    </header>
  );
}

export function OpsErrorBanner({ message }: { message: string }) {
  return (
    <p className="rounded-md border border-red-300/30 bg-red-300/5 px-4 py-3 text-[14px] text-red-200">
      {message}
    </p>
  );
}

export function OpsInfoBanner({
  message,
  tone = "neutral",
}: {
  message: React.ReactNode;
  tone?: "neutral" | "amber";
}) {
  const cls =
    tone === "amber"
      ? "border-amber-300/30 bg-amber-300/5 text-amber-100"
      : "border-foreground/10 bg-foreground/[0.03] text-foreground/75";
  return <p className={cn("rounded-md border px-4 py-3 text-[14px]", cls)}>{message}</p>;
}

export function OpsStatCard({
  icon: Icon,
  label,
  value,
  detail,
  tone = "default",
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  detail?: string;
  tone?: "default" | "emerald" | "amber" | "red";
}) {
  const toneCls =
    tone === "emerald"
      ? "text-emerald-300"
      : tone === "amber"
        ? "text-amber-800 dark:text-amber-300"
        : tone === "red"
          ? "text-red-700 dark:text-red-300"
          : "text-foreground";
  return (
    <div className={cn(SURFACE_CARD_CLASS, "p-4")}>
      <div className="flex items-center gap-2 text-[12px] uppercase tracking-[0.16em] text-foreground/65">
        <Icon className="h-3.5 w-3.5" />
        {label}
      </div>
      <div
        className={cn(
          "mt-2 font-medium tabular-nums",
          detail ? "text-[22px]" : "font-mono text-[24px] font-semibold",
          toneCls
        )}
      >
        {value}
      </div>
      {detail && <p className="mt-1 text-[13px] text-foreground/65">{detail}</p>}
    </div>
  );
}

export function OpsBoolStatusPill({ ok, label }: { ok: boolean; label: string }) {
  return (
    <span
      className={cn(
        "inline-flex w-fit rounded-full border px-2 py-0.5 text-[12px]",
        ok ? "border-emerald-300/30 text-emerald-200" : "border-amber-300/30 text-amber-200"
      )}
    >
      {label}
    </span>
  );
}

export function OpsFilterChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "rounded-full border px-3 py-1 text-[13px] transition-colors",
        active
          ? "border-[hsl(var(--brand-cyan))]/40 bg-[hsl(var(--brand-cyan))]/10 text-foreground"
          : "border-foreground/10 text-foreground/70 hover:border-foreground/20"
      )}
    >
      {children}
    </button>
  );
}

export const OPS_FORM_INPUT_CLASS =
  "mt-1 w-full rounded-lg border border-foreground/10 bg-[#0B0F10] px-3 py-2 text-[15px] text-foreground placeholder:text-foreground/65 focus:border-[hsl(var(--brand-cyan))]/50 focus:outline-none";

export function OpsFormField({
  label,
  hint,
  required,
  children,
}: {
  label: string;
  hint?: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label className="text-[13px] font-medium text-foreground">
        {label}
        {required && <span className="text-red-700 dark:text-red-300"> *</span>}
      </label>
      {hint && <p className="text-[12px] text-foreground/55">{hint}</p>}
      {children}
    </div>
  );
}
