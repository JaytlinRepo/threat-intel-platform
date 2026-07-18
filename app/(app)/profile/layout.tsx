// Profile area — visually distinct from the work surface. Different chrome
// (subdued header, no top-nav highlight), clear "back to platform" affordance.

"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { cn } from "@/lib/utils";
import { useCurrentUser, useIsAdmin } from "@/components/profile/use-current-user";
import { useOpsAccess } from "@/components/ops/use-ops-access";
import { THREATGRID_PLATFORM_ADMIN_TITLE } from "@/lib/copy/admin-terminology";
import { canAccessDeveloperConsole } from "@/lib/rbac";
import { TooltipInfo } from "@/components/ui/tooltip-info";
import {
  APP_PAGE_TITLE,
  DASHBOARD_EYEBROW,
} from "@/components/dashboard/dashboard-typography";

interface Section {
  href: string;
  label: string;
  admin: boolean;
  /** Visible only to the Developer role (not User or Tenant admin). */
  developer?: boolean;
  group: "personal" | "team" | "integrations" | "organization";
}

const SECTIONS: Section[] = [
  { href: "/profile/account", label: "Profile", admin: false, group: "personal" },
  { href: "/profile/activity", label: "Activity", admin: false, group: "personal" },
  { href: "/profile/submit-indicator", label: "Submit indicator", admin: false, group: "personal" },
  { href: "/profile/notifications", label: "Notifications", admin: false, group: "personal" },
  { href: "/profile/api-keys", label: "Personal API tokens", admin: false, group: "personal" },
  { href: "/profile/developers", label: "Developers", admin: false, developer: true, group: "personal" },
  { href: "/profile/support", label: "Support", admin: false, group: "personal" },

  // Team management — admin-only
  { href: "/profile/team/members", label: "Team members", admin: true, group: "team" },
  { href: "/profile/team/cases", label: "Cases & workload", admin: true, group: "team" },
  { href: "/profile/team/quality", label: "Analyst quality", admin: true, group: "team" },

  // Plumbing — bidirectional integrations + identity
  { href: "/profile/integrations", label: "Connectors", admin: true, group: "integrations" },
  { href: "/profile/service-principals", label: "Service principals", admin: true, group: "integrations" },
  { href: "/profile/webhooks", label: "Webhooks", admin: true, group: "integrations" },
  { href: "/profile/identity", label: "Identity provider", admin: true, group: "integrations" },

  // Organization — tenant admin operational settings
  { href: "/profile/audit", label: "Audit log", admin: true, group: "organization" },
  { href: "/profile/consortium", label: "Consortium hub", admin: true, group: "organization" },
];

const GROUP_LABEL: Record<Section["group"], string> = {
  personal: "Personal",
  team: "Team",
  integrations: "Integrations",
  organization: "Organization",
};

function profilePageTitle(pathname: string): { title: string; description: string } {
  const match = SECTIONS.find(
    (s) => pathname === s.href || (s.href !== "/profile" && pathname.startsWith(`${s.href}/`))
  );
  if (match) {
    const descriptions: Partial<Record<string, string>> = {
      "/profile/account": "Name, title, and access level.",
      "/profile/activity": "Your recent actions across the platform.",
      "/profile/submit-indicator": "Contribute a new IOC to the inventory.",
      "/profile/notifications": "Alert preferences and delivery channels.",
      "/profile/api-keys": "Personal API tokens for automation.",
      "/profile/developers": "API v1 endpoints for tenant data.",
      "/profile/support": "Email the support team for help with your account or the platform.",
      "/profile/team/members": "Invite and manage analysts.",
      "/profile/team/cases": "Case counts and per-analyst load.",
      "/profile/team/quality": "Promotion accuracy and override rate per analyst.",
      "/profile/integrations": "Inbound and outbound connectors.",
      "/profile/service-principals": "Non-human API access for integrations and SOAR playbooks.",
      "/profile/webhooks": "Outbound notifications when platform state changes.",
      "/profile/identity": "Single source of truth for who can sign in.",
      "/profile/audit": "Every action that affects data state is logged immutably.",
      "/profile/consortium": "Optional multi-partner mode for ISAC and consortium operators.",
    };
    return {
      title: match.label,
      description: descriptions[match.href] ?? "",
    };
  }
  return { title: "My account", description: "" };
}

export default function ProfileLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const user = useCurrentUser();
  const isAdmin = useIsAdmin();
  const isDeveloper = canAccessDeveloperConsole(user);
  const { access } = useOpsAccess(user?.id);
  const canAccessOps = access?.canAccessOps ?? false;
  const { title, description } = profilePageTitle(pathname);

  if (!user) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center text-[14px] text-foreground/70">
        Loading account…
      </div>
    );
  }

  return (
    <div className="w-full min-w-0">
      <Link
        href="/home"
        className="inline-flex items-center gap-1.5 text-[15px] text-foreground/70 hover:text-foreground"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to platform
      </Link>
      <header className="mt-4 space-y-1.5">
        <div className={DASHBOARD_EYEBROW}>Account</div>
        <div className="flex items-center gap-2">
          <h1 className={APP_PAGE_TITLE}>{title}</h1>
          {description ? <TooltipInfo>{description}</TooltipInfo> : null}
        </div>
      </header>

      <div className="mt-8 grid grid-cols-1 lg:grid-cols-[240px_1fr] gap-10">
        <nav className="space-y-5">
          {(["personal", "team", "integrations", "organization"] as const).map((g) => {
            const items = SECTIONS.filter(
              (s) =>
                s.group === g &&
                (isAdmin || !s.admin) &&
                (isDeveloper || !s.developer)
            );
            if (items.length === 0) return null;
            return (
              <div key={g} className="space-y-0.5">
                <div className="px-3 pb-1 text-[12px] uppercase tracking-[0.18em] text-foreground/65">
                  {GROUP_LABEL[g]}
                </div>
                {items.map((s) => {
                  const active = pathname === s.href || (s.href !== "/profile" && pathname.startsWith(`${s.href}/`));
                  return (
                    <Link
                      key={s.href}
                      href={s.href}
                      className={cn(
                        "block rounded-lg px-3 py-1.5 text-[15px] transition-colors",
                        active
                          ? "bg-gradient-to-b from-[hsl(var(--brand-magenta)/0.12)] to-[hsl(var(--brand-cyan)/0.06)] font-medium text-foreground ring-1 ring-inset ring-foreground/[0.06]"
                          : "text-foreground/70 hover:bg-foreground/[0.04] hover:text-foreground"
                      )}
                    >
                      {s.label}
                    </Link>
                  );
                })}
              </div>
            );
          })}
          {canAccessOps && (
            <div className="border-t border-foreground/10 pt-4">
              <Link
                href="/ops/enrichment-health"
                className="block rounded-md px-3 py-1.5 text-[14px] text-foreground/60 transition-colors hover:bg-foreground/[0.04] hover:text-foreground"
              >
                {THREATGRID_PLATFORM_ADMIN_TITLE}
              </Link>
            </div>
          )}
        </nav>
        <section className="min-w-0">{children}</section>
      </div>
    </div>
  );
}
