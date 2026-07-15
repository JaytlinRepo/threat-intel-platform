"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { signIn, signOut, useSession } from "next-auth/react";
import { useMemo } from "react";
import { useStore } from "@/lib/store";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ROLE_LABEL, canSubmit } from "@/lib/rbac";
import { Badge } from "@/components/ui/badge";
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

export function AvatarMenu() {
  const router = useRouter();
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
        <button
          type="button"
          onClick={() => void handleSignOut()}
          className="inline-flex items-center gap-2 rounded-md px-2 py-1.5 text-[14px] text-foreground/75 hover:bg-foreground/[0.06]"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign out
        </button>
      );
    }
    return (
      <span
        className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-primary/20 text-[12px] font-semibold text-foreground/50"
        aria-hidden
      />
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="inline-flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-foreground/[0.06] transition-colors"
        >
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary text-[12px] font-semibold text-primary-foreground">
            {initials(user.fullName)}
          </span>
          <span className="hidden md:inline text-[15px] text-foreground">{user.fullName}</span>
          <ChevronDown className="h-3 w-3 text-foreground/65" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-64 max-h-[min(85vh,28rem)] overflow-y-auto"
      >
        <DropdownMenuLabel className="px-3 py-2.5">
          <div className="text-[15px] font-semibold text-foreground">{user.fullName}</div>
          {user.positionTitle && (
            <div className="mt-0.5 text-[13px] text-foreground/70">{user.positionTitle}</div>
          )}
          <div className="mt-1.5 flex items-center gap-2">
            <Badge variant="outline" className="text-[11px] uppercase tracking-widest">
              {ROLE_LABEL[user.role]}
            </Badge>
          </div>
        </DropdownMenuLabel>

        <DropdownMenuSeparator />

        <div className="px-3 py-2">
          <div className="mb-1.5 text-[11px] uppercase tracking-widest text-foreground/50">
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
            <DropdownMenuLabel className="px-3 py-1 text-[11px] uppercase tracking-widest text-foreground/50">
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

            <DropdownMenuLabel className="px-3 py-1 text-[11px] uppercase tracking-widest text-foreground/50">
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
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
