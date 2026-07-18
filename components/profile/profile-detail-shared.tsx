import { Lock } from "lucide-react";
import { BRAND_PANEL_CLASS } from "@/components/design-system/brand-surface";
import { cn } from "@/lib/utils";
import { useIsAdmin } from "@/components/profile/use-current-user";

export const PROFILE_ADMIN_ONLY_MESSAGE =
  "This area is tenant admin only. Contact your admin if you need access.";

export function ProfileAdminDenied({
  message = "Team management is admin-only. Contact your admin if you need access.",
}: {
  message?: string;
}) {
  return (
    <div className={cn(BRAND_PANEL_CLASS, "p-8")}>
      <div className="flex items-center gap-3">
        <span className="flex h-9 w-9 items-center justify-center rounded-md bg-foreground/[0.06] dark:bg-black/40">
          <Lock className="h-4 w-4 text-foreground/80" />
        </span>
        <div>
          <div className="text-[12px] uppercase tracking-[0.18em] text-foreground/70">
            Tenant admin only
          </div>
          <p className="mt-1 text-[14px] text-foreground/85">{message}</p>
        </div>
      </div>
    </div>
  );
}

export function ProfileAdminGate({
  children,
  message,
}: {
  children: React.ReactNode;
  message?: string;
}) {
  const isAdmin = useIsAdmin();
  if (!isAdmin) return <ProfileAdminDenied message={message} />;
  return <>{children}</>;
}

export function ProfilePermissionDenied({ message }: { message: string }) {
  return (
    <div className={cn(BRAND_PANEL_CLASS, "p-10")}>
      <div className="flex items-center gap-3">
        <span className="flex h-9 w-9 items-center justify-center rounded-md bg-foreground/[0.06] dark:bg-black/40">
          <Lock className="h-4 w-4 text-foreground/80" />
        </span>
        <div>
          <div className="text-[12px] uppercase tracking-[0.18em] text-foreground/70">
            Permission denied
          </div>
          <p className="mt-1 text-[14px] text-foreground/85">{message}</p>
        </div>
      </div>
    </div>
  );
}

export function ProfileField({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-foreground/5 pb-2">
      <dt className="text-[13px] uppercase tracking-[0.14em] text-foreground/65">{label}</dt>
      <dd className="text-[14px] text-foreground">{value}</dd>
    </div>
  );
}

export function ProfileMetricTile({
  label,
  value,
}: {
  label: string;
  value: string | number;
}) {
  return (
    <div className="rounded-lg border border-foreground/10 bg-foreground/[0.02] px-4 py-3">
      <div className="text-[12px] uppercase tracking-[0.14em] text-foreground/65">{label}</div>
      <div className="mt-1 font-mono text-[18px] tabular-nums text-foreground">{value}</div>
    </div>
  );
}

export function ProfilePermissionToggle({
  label,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative mx-auto block h-6 w-10 shrink-0 rounded-full border transition-colors disabled:cursor-not-allowed disabled:opacity-40",
        checked
          ? "border-emerald-400/40 bg-emerald-400/15"
          : "border-foreground/20 bg-foreground/[0.04] dark:bg-black/20"
      )}
    >
      <span
        className={cn(
          "absolute top-0.5 h-4 w-4 rounded-full bg-primary transition-transform",
          checked ? "left-[18px]" : "left-0.5"
        )}
      />
    </button>
  );
}
