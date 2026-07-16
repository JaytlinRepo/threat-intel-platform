"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { ArrowLeft } from "lucide-react";
import { useCurrentUser } from "@/components/ops/use-current-user";
import { useOpsAccess } from "@/components/ops/use-ops-access";
import {
  THREATGRID_PLATFORM_ADMIN_SUBTITLE,
  THREATGRID_PLATFORM_ADMIN_TITLE,
} from "@/lib/copy/admin-terminology";
import { TooltipInfo } from "@/components/ui/tooltip-info";
import { cn } from "@/lib/utils";

export default function OpsLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const user = useCurrentUser();
  const { access, loading } = useOpsAccess(user?.id);

  useEffect(() => {
    if (!access) return;
    if (!access.canAccessOps) {
      router.replace("/home");
    } else if (
      !access.enrollmentEnabled &&
      (pathname === "/ops/customers" || pathname.startsWith("/ops/customers/"))
    ) {
      router.replace("/ops/enrichment-health");
    }
  }, [access, pathname, router]);

  if (!user || loading) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center text-[14px] text-foreground/70">
        Loading platform console…
      </div>
    );
  }

  if (!access?.canAccessOps) {
    return null;
  }

  const sections = [
    ...(access.enrollmentEnabled
      ? [{ href: "/ops/customers", label: "Customer tenants" } as const]
      : []),
    { href: "/ops/enrichment-health", label: "Enrichment health" } as const,
    { href: "/ops/platform-integrations", label: "Platform integrations" } as const,
    { href: "/ops/connector-health", label: "Connector health" } as const,
    { href: "/ops/product-updates", label: "Product updates" } as const,
    { href: "/ops/audit-destination", label: "Audit destination" } as const,
    { href: "/ops/tenant-infrastructure", label: "Tenant infrastructure" } as const,
  ];

  return (
    <div className="mx-auto max-w-6xl">
      <Link
        href="/home"
        className="inline-flex items-center gap-1.5 text-[15px] text-foreground/70 hover:text-foreground"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to workbench
      </Link>
      <header className="mt-4">
        <div className="text-[12px] uppercase tracking-[0.18em] text-foreground/70">
          {THREATGRID_PLATFORM_ADMIN_TITLE}
        </div>
        <div className="mt-2 flex items-center gap-2">
          <h1 className="text-[28px] leading-[1.1] font-medium tracking-[-0.02em] text-foreground">
            Platform owner console
          </h1>
          <TooltipInfo>{THREATGRID_PLATFORM_ADMIN_SUBTITLE}</TooltipInfo>
        </div>
      </header>

      <div className="mt-8 grid grid-cols-1 gap-10 lg:grid-cols-[220px_1fr]">
        <nav className="space-y-0.5">
          {sections.map((s) => {
            const active = pathname === s.href || pathname.startsWith(`${s.href}/`);
            return (
              <Link
                key={s.href}
                href={s.href}
                className={cn(
                  "block rounded-md px-3 py-1.5 text-[15px] transition-colors",
                  active
                    ? "bg-foreground/[0.06] dark:bg-black/40 font-medium text-foreground"
                    : "text-foreground/70 hover:bg-foreground/[0.04] hover:text-foreground"
                )}
              >
                {s.label}
              </Link>
            );
          })}
        </nav>
        <section className="min-w-0">{children}</section>
      </div>
    </div>
  );
}
