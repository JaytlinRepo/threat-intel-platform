"use client";

import Link from "next/link";
import { ProfileAdminDenied } from "@/components/profile/profile-detail-shared";
import { useCurrentUser } from "@/components/profile/use-current-user";
import { TooltipInfo } from "@/components/ui/tooltip-info";
import {
  DEVELOPER_API_AUTH_NOTE,
  DEVELOPER_API_ENDPOINTS,
} from "@/lib/api/developer-catalog";
import { BRAND_NAME } from "@/lib/brand";
import { canAccessDeveloperConsole } from "@/lib/rbac";
import { isPersistenceEnabledClient } from "@/lib/persistence/config";

export default function ProfileDevelopersPage() {
  const user = useCurrentUser();
  const persistenceOn = isPersistenceEnabledClient();

  if (!user) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center text-[14px] text-foreground/70">
        Loading account…
      </div>
    );
  }

  if (!canAccessDeveloperConsole(user)) {
    return (
      <ProfileAdminDenied message="Developers catalog is available to the Developer role only." />
    );
  }

  return (
    <div className="space-y-8">
      <header>
        <div className="flex items-center gap-2">
          <h2 className="text-[18px] font-medium tracking-tight text-foreground">
            API v1
          </h2>
          <TooltipInfo>
            REST endpoints for tenant data under /api/v1. Create a personal API token under Personal
            API tokens to call these routes.
          </TooltipInfo>
        </div>
        <p className="mt-2 text-[14px] text-foreground/70">
          Full reference with curl examples and mock responses:{" "}
          <Link href="/docs/api" className="underline hover:text-foreground">
            Developer API docs
          </Link>
          .
        </p>
      </header>

      <section className="rounded-xl border border-foreground/10 bg-card p-5 space-y-3">
        <h3 className="text-[15px] font-medium text-foreground">Authentication</h3>
        <p className="max-w-2xl text-[14px] leading-relaxed text-foreground/70">
          {DEVELOPER_API_AUTH_NOTE}
        </p>
        <p className="text-[14px] text-foreground/70">
          {persistenceOn ? (
            <>
              Persistence is enabled — endpoints accept Bearer tokens now. Manage keys on{" "}
              <Link href="/profile/api-keys" className="underline hover:text-foreground">
                Personal API tokens
              </Link>
              .
            </>
          ) : (
            <>
              Persistence is off in this environment — create tokens today; live HTTP access ships
              when <code className="mx-1 rounded bg-foreground/5 px-1 py-0.5 text-[12px]">DATABASE_URL</code>{" "}
              is configured.
            </>
          )}
        </p>
      </section>

      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <h3 className="text-[15px] font-medium text-foreground">Data endpoints</h3>
          <TooltipInfo>
            Responses are JSON. List routes are paginated (
            <code className="text-[12px]">limit</code>, page token in{" "}
            <code className="text-[12px]">cursor</code>
            ). {BRAND_NAME} never returns bare indicators — submit paths still require analytical
            context.
          </TooltipInfo>
        </div>

        <ul className="divide-y divide-foreground/[0.06] rounded-xl border border-foreground/10 bg-card">
          {DEVELOPER_API_ENDPOINTS.map((endpoint) => (
            <li
              key={`${endpoint.method}:${endpoint.path}`}
              className="flex flex-col gap-2 px-5 py-4 sm:flex-row sm:items-start sm:justify-between"
            >
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <MethodBadge method={endpoint.method} />
                  <code className="font-mono text-[13px] text-foreground">{endpoint.path}</code>
                </div>
                <p className="text-[14px] text-foreground/75">{endpoint.summary}</p>
                {endpoint.notes ? (
                  <p className="text-[13px] text-foreground/60">{endpoint.notes}</p>
                ) : null}
              </div>
              <div className="shrink-0 text-[12px] uppercase tracking-[0.14em] text-foreground/55">
                {Array.isArray(endpoint.permission)
                  ? endpoint.permission.join(" · ")
                  : endpoint.permission}
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function MethodBadge({ method }: { method: string }) {
  return (
    <span className="inline-flex min-w-[3.25rem] justify-center rounded border border-foreground/15 bg-foreground/[0.04] dark:bg-black/20 px-1.5 py-0.5 font-mono text-[11px] font-medium uppercase tracking-wide text-foreground/80">
      {method}
    </span>
  );
}
