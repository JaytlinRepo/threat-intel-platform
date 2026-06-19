// Profile area — visually distinct from the work surface. Different chrome
// (subdued header, no top-nav highlight), clear "back to platform" affordance.

"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { cn } from "@/lib/utils";
import { useStore } from "@/lib/store";

interface Section {
  href: string;
  label: string;
  admin: boolean;
  group: "personal" | "team" | "integrations" | "platform";
}

const SECTIONS: Section[] = [
  { href: "/profile/account", label: "Profile", admin: false, group: "personal" },
  { href: "/profile/activity", label: "Activity", admin: false, group: "personal" },
  { href: "/profile/notifications", label: "Notifications", admin: false, group: "personal" },
  { href: "/profile/api-keys", label: "Personal API tokens", admin: false, group: "personal" },

  // Team management — admin-only, lifted out of the indicator surfaces
  { href: "/profile/team/quality", label: "Analyst quality", admin: true, group: "team" },
  { href: "/profile/team/workload", label: "Workload", admin: true, group: "team" },
  { href: "/profile/team/cases", label: "Cases", admin: true, group: "team" },

  // Plumbing — bidirectional integrations + identity + audit destination
  { href: "/profile/integrations", label: "Connectors", admin: true, group: "integrations" },
  { href: "/profile/service-principals", label: "Service principals", admin: true, group: "integrations" },
  { href: "/profile/webhooks", label: "Webhooks", admin: true, group: "integrations" },
  { href: "/profile/identity", label: "Identity provider", admin: true, group: "integrations" },
  { href: "/profile/audit-destination", label: "Audit destination", admin: true, group: "integrations" },

  // Platform-level config
  { href: "/profile/roles", label: "Roles & permissions", admin: true, group: "platform" },
  { href: "/profile/tenant", label: "Tenant", admin: true, group: "platform" },
  { href: "/profile/consortium", label: "Consortium hub", admin: true, group: "platform" },
  { href: "/profile/sources", label: "Source reliability", admin: true, group: "platform" },
  { href: "/profile/audit", label: "Audit log", admin: true, group: "platform" },
];

const GROUP_LABEL: Record<Section["group"], string> = {
  personal: "Personal",
  team: "Team",
  integrations: "Integrations",
  platform: "Platform",
};

export default function ProfileLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const user = useStore((s) => s.users.find((u) => u.id === s.currentUserId)!);
  const isAdmin = user.role === "admin";

  return (
    <div className="mx-auto max-w-6xl">
      <Link
        href="/home"
        className="inline-flex items-center gap-1.5 text-[15px] text-[#D6D8D8]/70 hover:text-[#D6D8D8]"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to platform
      </Link>
      <header className="mt-4">
        <div className="text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
          Account
        </div>
        <h1 className="mt-2 text-[28px] leading-[1.1] font-medium tracking-[-0.02em] text-[#D6D8D8]">
          My account
        </h1>
        <p className="mt-1 text-[15px] text-[#D6D8D8]/70">
          Profile, notifications, personal API tokens{isAdmin && ", and tenant settings"}.
        </p>
      </header>

      <div className="mt-8 grid grid-cols-1 lg:grid-cols-[240px_1fr] gap-10">
        <nav className="space-y-5">
          {(["personal", "team", "integrations", "platform"] as const).map((g) => {
            const items = SECTIONS.filter(
              (s) => s.group === g && (isAdmin || !s.admin)
            );
            if (items.length === 0) return null;
            return (
              <div key={g} className="space-y-0.5">
                <div className="px-3 pb-1 text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/65">
                  {GROUP_LABEL[g]}
                </div>
                {items.map((s) => {
                  const active = pathname === s.href || (s.href !== "/profile" && pathname.startsWith(`${s.href}/`));
                  return (
                    <Link
                      key={s.href}
                      href={s.href}
                      className={cn(
                        "block rounded-md px-3 py-1.5 text-[15px] transition-colors",
                        active
                          ? "bg-white/[0.06] text-[#D6D8D8] font-medium"
                          : "text-[#D6D8D8]/70 hover:bg-white/[0.04] hover:text-[#D6D8D8]"
                      )}
                    >
                      {s.label}
                    </Link>
                  );
                })}
              </div>
            );
          })}
        </nav>
        <section className="min-w-0">{children}</section>
      </div>
    </div>
  );
}
