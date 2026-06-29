import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  action?: { label: string; href?: string; onClick?: () => void };
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-xl border border-dashed border-white/15 bg-white/[0.02] px-6 py-14 text-center",
        className
      )}
    >
      <Icon className="h-8 w-8 text-[#D6D8D8]/45" />
      <h3 className="mt-4 text-[16px] font-medium text-[#D6D8D8]">{title}</h3>
      <p className="mt-2 max-w-md text-[14px] leading-relaxed text-[#D6D8D8]/70">{description}</p>
      {action && (
        action.href ? (
          <Link
            href={action.href}
            className="mt-6 inline-flex items-center rounded-full border border-[#D6D8D8]/30 bg-white/[0.04] px-4 py-2 text-[14px] font-medium text-[#D6D8D8] transition-colors hover:border-[#D6D8D8]/50 hover:bg-white/[0.06]"
          >
            {action.label}
          </Link>
        ) : (
          <button
            type="button"
            onClick={action.onClick}
            className="mt-6 inline-flex items-center rounded-full border border-[#D6D8D8]/30 bg-white/[0.04] px-4 py-2 text-[14px] font-medium text-[#D6D8D8] transition-colors hover:border-[#D6D8D8]/50 hover:bg-white/[0.06]"
          >
            {action.label}
          </button>
        )
      )}
    </div>
  );
}

export function EmptyStateInline({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <p className={cn("text-[14px] text-[#D6D8D8]/70", className)}>{children}</p>
  );
}
