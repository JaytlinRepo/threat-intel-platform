// Profile area — visually distinct from the work surface. Different chrome
// (subdued header, no top-nav highlight), clear "back to platform" affordance.

"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { cn } from "@/lib/utils";
import { useStore } from "@/lib/store";

const SECTIONS = [
  { href: "/profile", label: "Profile", admin: false },
  { href: "/profile/notifications", label: "Notifications", admin: false },
  { href: "/profile/api-keys", label: "API keys", admin: false },
  { href: "/profile/integrations", label: "Integrations", admin: true },
  { href: "/profile/roles", label: "Roles & permissions", admin: true },
  { href: "/profile/tenant", label: "Tenant", admin: true },
  { href: "/profile/sources", label: "Source reliability", admin: true },
  { href: "/profile/audit", label: "Audit log", admin: true },
];

export default function ProfileLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const user = useStore((s) => s.users.find((u) => u.id === s.currentUserId)!);
  const isAdmin = user.role === "admin";

  return (
    <div className="mx-auto max-w-6xl">
      <Link
        href="/home"
        className="inline-flex items-center gap-1.5 text-[13px] text-[#D6D8D8]/55 hover:text-[#D6D8D8]"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to platform
      </Link>
      <header className="mt-4">
        <div className="text-[10px] uppercase tracking-[0.18em] text-[#D6D8D8]/55">
          Profile &amp; settings
        </div>
        <h1 className="mt-2 text-[28px] leading-[1.1] font-medium tracking-[-0.02em] text-[#D6D8D8]">
          Configuration
        </h1>
        <p className="mt-1 text-[13px] text-[#D6D8D8]/55">
          Personal preferences{isAdmin && " · tenant administration"}.
        </p>
      </header>

      <div className="mt-8 grid grid-cols-1 lg:grid-cols-[220px_1fr] gap-10">
        <nav className="space-y-0.5">
          {SECTIONS.filter((s) => isAdmin || !s.admin).map((s) => {
            const active = pathname === s.href;
            return (
              <Link
                key={s.href}
                href={s.href}
                className={cn(
                  "block rounded-md px-3 py-1.5 text-[13px] transition-colors",
                  active
                    ? "bg-white/[0.06] text-[#D6D8D8] font-medium"
                    : "text-[#D6D8D8]/65 hover:bg-white/[0.04] hover:text-[#D6D8D8]"
                )}
              >
                {s.label}
                {s.admin && !active && (
                  <span className="ml-2 text-[9px] uppercase tracking-widest text-[#D6D8D8]/40">
                    admin
                  </span>
                )}
              </Link>
            );
          })}
        </nav>
        <section className="min-w-0">{children}</section>
      </div>
    </div>
  );
}
