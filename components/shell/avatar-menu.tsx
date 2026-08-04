"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { signIn, signOut, useSession } from "next-auth/react";
import { useMemo, useState } from "react";
import { useStore } from "@/lib/store";
import {
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { ROLE_LABEL, canSubmit } from "@/lib/rbac";
import {
  Activity,
  ChevronDown,
  Code2,
  LifeBuoy,
  LogOut,
  Plus,
  ShieldCheck,
  UserCog,
} from "lucide-react";
import { DEFAULT_DEMO_ADMIN_ID, DEFAULT_DEMO_DEVELOPER_ID, DEFAULT_DEMO_USER_ID } from "@/lib/demo-session";
import {
  demoLoginEnabled,
  demoLoginProviderEnabled,
  userMayUseDemoLogin,
} from "@/lib/auth/demo-login-enabled";
import { ThemeToggle } from "@/components/shell/theme-toggle";
import { buildLookupLoginUrl, LOOKUP_HOME_PATH } from "@/lib/lookup-product";
import { canAccessDeveloperConsole } from "@/lib/rbac";
import type { Role, User } from "@/lib/types";

const DEMO_PERSONAS = [
  { id: DEFAULT_DEMO_USER_ID, label: "Analyst (Priya)", name: "Priya Iyer" },
  { id: DEFAULT_DEMO_ADMIN_ID, label: "Admin (Kira)", name: "Kira Volkov" },
] as const;

const DEMO_USER_IDS = new Set<string>([
  DEFAULT_DEMO_USER_ID,
  DEFAULT_DEMO_ADMIN_ID,
  DEFAULT_DEMO_DEVELOPER_ID,
]);

function initials(name: string): string {
  return name
    .split(" ")
    .map((s) => s[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

/** The account menu body — renders inside a DropdownMenuContent. Lives in the
 *  hamburger menu (with the nav) on the enterprise shell. */
export function AccountMenuItems() {
  const router = useRouter();
  const [expanded, setExpanded] = useState(false);
  const { data: session, status } = useSession();
  const users = useStore((s) => s.users);
  const currentUserId = useStore((s) => s.currentUserId);
  const setCurrentUser = useStore((s) => s.setCurrentUser);
  const signOutDemo = useStore((s) => s.signOutDemo);

  const storeUser = users.find((u) => u.id === currentUserId);
  const sessionUser = useMemo((): User | null => {
    if (!session?.userId) return null;
    const fullName =
      session.user?.name?.trim() ||
      session.user?.email?.split("@")[0] ||
      "Account";
    return {
      id: session.userId,
      fullName,
      email: session.user?.email ?? "",
      role: (session.role ?? "user") as Role,
      team: "",
      canRead: true,
      canEdit: false,
      canSubmitIndicators: false,
      tenantId: session.tenantId,
    };
  }, [session]);

  // Prefer store user when it matches the signed-in session; otherwise session
  // identity so Lookup accounts never lose the menu on the enterprise shell.
  const user =
    (session?.userId && storeUser?.id === session.userId ? storeUser : null) ||
    sessionUser ||
    storeUser;

  const isLookupSession = session?.productKind === "analyst_ide";
  const mayUseDemo = userMayUseDemoLogin(session?.canAccessDemoLogin);
  const showDemoPersonas =
    mayUseDemo &&
    !isLookupSession &&
    (demoLoginEnabled()
      ? status !== "authenticated" ||
        !session?.userId ||
        DEMO_USER_IDS.has(session.userId) ||
        Boolean(session?.canAccessDemoLogin)
      : Boolean(session?.canAccessDemoLogin));
  const showDemoEntryForLookup =
    mayUseDemo &&
    Boolean(session?.canAccessDemoLogin) &&
    isLookupSession &&
    status === "authenticated";

  async function switchDemoPersona(userId: string) {
    setCurrentUser(userId);
    if (status === "authenticated" && demoLoginProviderEnabled()) {
      let proof: string | undefined;
      if (isLookupSession) {
        const { ideMintDemoSwitchProofAction } = await import("@/lib/ide/actions");
        proof = (await ideMintDemoSwitchProofAction(userId)).proof;
      }
      const result = await signIn("demo", { userId, proof, redirect: false });
      if (result?.ok) {
        window.location.assign("/home");
      }
    }
  }

  async function handleSignOut() {
    signOutDemo();
    if (status === "authenticated") {
      const callbackUrl = isLookupSession ? buildLookupLoginUrl() : "/login";
      await signOut({ callbackUrl });
      return;
    }
    router.push("/");
  }

  if (!user) {
    if (status === "authenticated") {
      return (
        <DropdownMenuItem
          onSelect={(e) => {
            e.preventDefault();
            void handleSignOut();
          }}
          className="flex items-center gap-2 text-[15px] text-foreground"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign out
        </DropdownMenuItem>
      );
    }
    return null;
  }

  return (
    <>
      {/* Collapsed avatar header — click to expand account settings so it doesn't
          crowd the nav below. */}
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        className="flex w-full items-center gap-2.5 rounded-sm px-3 py-2.5 text-left transition-colors hover:bg-foreground/[0.04]"
      >
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-[12px] font-semibold text-primary-foreground">
          {initials(user.fullName)}
        </span>
        <div className="min-w-0 flex-1">
          <div className="truncate text-[15px] font-semibold text-foreground">{user.fullName}</div>
          <div className="truncate text-[12px] text-foreground/60">
            {user.email?.trim() || user.positionTitle || ROLE_LABEL[user.role]}
          </div>
          {(session?.tenantId || user.tenantId) && (
            <div className="mt-0.5 truncate font-mono text-[10px] text-foreground/45" title={session?.tenantId || user.tenantId}>
              {session?.tenantId || user.tenantId}
            </div>
          )}
        </div>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-foreground/55 transition-transform ${
            expanded ? "rotate-180" : ""
          }`}
        />
      </button>

      {expanded && (
        <div>
          <DropdownMenuSeparator />

          <div className="px-3 py-2">
            <div className="mb-1.5 text-[11px] uppercase tracking-widest text-foreground/65">
              Appearance
            </div>
            <ThemeToggle className="w-full justify-stretch [&>button]:flex-1" />
          </div>

          <DropdownMenuSeparator />

        <DropdownMenuItem
          onSelect={(e) => {
            e.preventDefault();
            void handleSignOut();
          }}
          className="flex items-center gap-2 text-[15px] text-foreground"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign out
        </DropdownMenuItem>

        {isLookupSession ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link href={LOOKUP_HOME_PATH} className="flex items-center gap-2 text-[15px]">
                Go to Lookup
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href="/lookup/account" className="flex items-center gap-2 text-[15px]">
                <UserCog className="h-3.5 w-3.5 text-foreground/70" />
                My account
              </Link>
            </DropdownMenuItem>
          </>
        ) : (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link href="/profile/account" className="flex items-center gap-2 text-[15px]">
                <UserCog className="h-3.5 w-3.5 text-foreground/70" />
                My account
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href="/profile/activity" className="flex items-center gap-2 text-[15px]">
                <Activity className="h-3.5 w-3.5 text-foreground/70" />
                Activity
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href="/profile/support" className="flex items-center gap-2 text-[15px]">
                <LifeBuoy className="h-3.5 w-3.5 text-foreground/70" />
                Support
              </Link>
            </DropdownMenuItem>
            {canAccessDeveloperConsole(user) && (
              <DropdownMenuItem asChild>
                <Link href="/profile/developers" className="flex items-center gap-2 text-[15px]">
                  <Code2 className="h-3.5 w-3.5 text-foreground/70" />
                  Developers
                </Link>
              </DropdownMenuItem>
            )}

            {canSubmit(user) && (
              <DropdownMenuItem asChild>
                <Link
                  href="/profile/submit-indicator"
                  className="flex items-center gap-2 text-[15px]"
                >
                  <Plus className="h-3.5 w-3.5 text-foreground/70" />
                  Submit indicator
                </Link>
              </DropdownMenuItem>
            )}

            {user.role === "admin" && (
              <DropdownMenuItem asChild>
                <Link
                  href="/profile/team/quality"
                  className="flex items-center gap-2 text-[15px]"
                >
                  <ShieldCheck className="h-3.5 w-3.5 text-foreground/70" />
                  Manage team
                </Link>
              </DropdownMenuItem>
            )}
          </>
        )}

        {showDemoEntryForLookup ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuLabel className="px-3 py-1 text-[11px] uppercase tracking-widest text-foreground/65">
              Enterprise demo
            </DropdownMenuLabel>
            {DEMO_PERSONAS.map(({ id, label, name }) => (
                <DropdownMenuItem
                  key={id}
                  onClick={() => void switchDemoPersona(id)}
                  className="flex items-center justify-between gap-2 py-1.5 text-[14px]"
                >
                  <span className="truncate">{label}</span>
                  <span className="text-[12px] text-foreground/55">{name}</span>
                </DropdownMenuItem>
              ))}
          </>
        ) : null}

        {showDemoPersonas ? (
          <>
            <DropdownMenuSeparator />

            <DropdownMenuLabel className="px-3 py-1 text-[11px] uppercase tracking-widest text-foreground/65">
              Demo persona
            </DropdownMenuLabel>

            {DEMO_PERSONAS.map(({ id, label, name }) => {
              const persona = users.find((u) => u.id === id);
              const active = id === currentUserId;
              return (
                <DropdownMenuItem
                  key={id}
                  onClick={() => void switchDemoPersona(id)}
                  disabled={active}
                  className="flex items-center justify-between gap-2 py-1.5 text-[14px]"
                >
                  <span className="inline-flex items-center gap-2 truncate">
                    <span
                      className={
                        "h-1.5 w-1.5 shrink-0 rounded-full " +
                        (active ? "bg-primary" : "bg-primary/25")
                      }
                    />
                    <span className="truncate">{label}</span>
                  </span>
                  <span className="text-[12px] text-foreground/55">
                    {persona?.fullName ?? name}
                  </span>
                </DropdownMenuItem>
              );
            })}
          </>
        ) : null}
        </div>
      )}
    </>
  );
}
