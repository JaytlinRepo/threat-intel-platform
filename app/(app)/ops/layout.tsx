"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowLeft, Shield } from "lucide-react";
import { useStore } from "@/lib/store";
import { isPlatformOperatorAction } from "@/lib/enrichment/health-actions";
import { cn } from "@/lib/utils";

const OPS_SECTIONS = [
  { href: "/ops/enrichment-health", label: "Enrichment health" },
] as const;

export default function OpsLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const user = useStore((s) => s.users.find((u) => u.id === s.currentUserId)!);
  const [allowed, setAllowed] = useState<boolean | null>(null);

  useEffect(() => {
    void isPlatformOperatorAction({ userId: user.id })
      .then(setAllowed)
      .catch(() => setAllowed(false));
  }, [user.id]);

  if (allowed === null) {
    return <p className="text-[15px] text-[#D6D8D8]/70">Checking access…</p>;
  }

  if (!allowed) {
    return (
      <div className="mx-auto max-w-lg space-y-4 rounded-xl border border-white/10 bg-card p-8 text-center">
        <Shield className="mx-auto h-8 w-8 text-[#D6D8D8]/50" />
        <h1 className="text-[18px] font-medium text-[#D6D8D8]">Platform operations</h1>
        <p className="text-[15px] text-[#D6D8D8]/70">
          This area is for platform operators only. Tenant administrators manage
          connectors, team settings, and audit in My account.
        </p>
        <Link
          href="/profile"
          className="inline-flex items-center gap-1.5 text-[15px] text-[hsl(var(--brand-cyan))] hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to My account
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl">
      <Link
        href="/home"
        className="inline-flex items-center gap-1.5 text-[15px] text-[#D6D8D8]/70 hover:text-[#D6D8D8]"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to workbench
      </Link>
      <header className="mt-4">
        <div className="text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
          Platform operations
        </div>
        <h1 className="mt-2 text-[28px] leading-[1.1] font-medium tracking-[-0.02em] text-[#D6D8D8]">
          Operator console
        </h1>
        <p className="mt-1 text-[15px] text-[#D6D8D8]/70">
          Vendor enrichment health, shared library metrics, and deployment signals — not visible to
          customer tenants.
        </p>
      </header>

      <div className="mt-8 grid grid-cols-1 gap-10 lg:grid-cols-[220px_1fr]">
        <nav className="space-y-0.5">
          {OPS_SECTIONS.map((s) => {
            const active =
              pathname === s.href || pathname.startsWith(`${s.href}/`);
            return (
              <Link
                key={s.href}
                href={s.href}
                className={cn(
                  "block rounded-md px-3 py-1.5 text-[15px] transition-colors",
                  active
                    ? "bg-white/[0.06] font-medium text-[#D6D8D8]"
                    : "text-[#D6D8D8]/70 hover:bg-white/[0.04] hover:text-[#D6D8D8]"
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
