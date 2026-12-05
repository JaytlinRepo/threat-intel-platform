"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { signIn, signOut, useSession } from "next-auth/react";
import { ChevronDown, Loader2, LogOut, UserCog } from "lucide-react";
import { trackLookupSignOut } from "@/components/ide/lookup-analytics-provider";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";
import { UsageMeterCompact } from "@/components/ide/usage-meter";
import { useLocale } from "@/components/i18n/locale-provider";
import { LOCALE_LABEL } from "@/lib/i18n/locales";
import { ideMintDemoSwitchProofAction, ideUsageSummaryAction } from "@/lib/ide/actions";
import { IDE_PLAN_LABEL } from "@/lib/ide/plans";
import type { UsageSummary } from "@/lib/ide/usage-math";
import {
  LOOKUP_ACCOUNT_PATH,
  LOOKUP_ACCOUNT_SETTINGS_PATH,
  LOOKUP_HOME_PATH,
  LOOKUP_PRODUCT_NAME,
  buildLookupLoginUrl,
} from "@/lib/lookup-product";
import {
  DEFAULT_DEMO_ADMIN_ID,
  DEFAULT_DEMO_USER_ID,
} from "@/lib/demo-session";
import { ThemeToggle } from "@/components/shell/theme-toggle";
import { cn } from "@/lib/utils";

type UsageState =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "loaded"; summary: UsageSummary }
  | { kind: "unavailable" };

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0]![0] ?? ""}${parts[1]![0] ?? ""}`.toUpperCase();
  }
  return (parts[0]?.slice(0, 2) ?? "?").toUpperCase();
}

const HOVER_CLOSE_DELAY_MS = 140;

function useHoverPinMenu() {
  const [open, setOpen] = useState(false);
  const pinnedRef = useRef(false);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cancelClose = useCallback(() => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const scheduleClose = useCallback(() => {
    cancelClose();
    if (pinnedRef.current) return;
    closeTimerRef.current = setTimeout(() => setOpen(false), HOVER_CLOSE_DELAY_MS);
  }, [cancelClose]);

  const onPointerEnter = useCallback(() => {
    cancelClose();
    setOpen(true);
  }, [cancelClose]);

  const onPointerLeave = useCallback(() => {
    scheduleClose();
  }, [scheduleClose]);

  const onTriggerPointerDown = useCallback(
    (event: React.PointerEvent<HTMLButtonElement>) => {
      event.preventDefault();
      pinnedRef.current = true;
      cancelClose();
      setOpen(true);
    },
    [cancelClose]
  );

  const onOpenChange = useCallback(
    (next: boolean) => {
      setOpen(next);
      if (!next) {
        pinnedRef.current = false;
        cancelClose();
      }
    },
    [cancelClose]
  );

  return {
    open,
    onOpenChange,
    onPointerEnter,
    onPointerLeave,
    onTriggerPointerDown,
  };
}

export function IdeAvatarMenu() {
  const { data: session } = useSession();
  const { t, locale } = useLocale();
  const displayName = session?.user?.name?.trim() || session?.user?.email?.split("@")[0] || t("common.account");
  const email = session?.user?.email;
  const planLabel = session?.idePlan ? IDE_PLAN_LABEL[session.idePlan] : null;
  const { open, onOpenChange, onPointerEnter, onPointerLeave, onTriggerPointerDown } =
    useHoverPinMenu();
  const [usage, setUsage] = useState<UsageState>({ kind: "idle" });

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setUsage((current) => (current.kind === "loaded" ? current : { kind: "loading" }));
    void ideUsageSummaryAction()
      .then((summary) => {
        if (cancelled) return;
        setUsage(summary ? { kind: "loaded", summary } : { kind: "unavailable" });
      })
      .catch(() => {
        if (cancelled) return;
        setUsage((current) => (current.kind === "loaded" ? current : { kind: "unavailable" }));
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  return (
    <DropdownMenu open={open} onOpenChange={onOpenChange} modal={false}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          onPointerEnter={onPointerEnter}
          onPointerLeave={onPointerLeave}
          onPointerDown={onTriggerPointerDown}
          className={cn(
            "inline-flex items-center gap-2 rounded-md px-2 py-1.5 transition-colors",
            "hover:bg-foreground/[0.08] hover:text-foreground",
            open && "bg-foreground/[0.08] text-foreground"
          )}
          aria-label={t("avatar.menuLabel")}
          aria-expanded={open}
        >
          <span
            className={cn(
              "flex h-7 w-7 items-center justify-center rounded-full bg-primary text-[12px] font-semibold text-primary-foreground transition-transform",
              open && "ring-2 ring-foreground/20"
            )}
          >
            {initials(displayName)}
          </span>
          <span className="hidden text-[14px] md:inline">{displayName}</span>
          <ChevronDown
            className={cn(
              "h-3 w-3 text-foreground/65 transition-transform duration-200",
              open && "rotate-180 text-foreground/85"
            )}
          />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-64 rounded-xl border-foreground/[0.08] bg-popover shadow-[0_20px_50px_-24px_hsl(var(--brand-magenta)/0.5)]"
        onPointerEnter={onPointerEnter}
        onPointerLeave={onPointerLeave}
      >
        <DropdownMenuLabel className="px-3 py-2.5">
          <div className="text-[15px] font-semibold text-foreground">{displayName}</div>
          {email && <div className="mt-0.5 truncate text-[13px] text-foreground/70">{email}</div>}
          {planLabel && (
            <div className="mt-1.5">
              <Badge variant="outline" className="text-[11px] uppercase tracking-widest">
                {planLabel}
              </Badge>
            </div>
          )}
        </DropdownMenuLabel>

        {usage.kind === "loading" && (
          <div className="flex items-center gap-2 px-3 pb-2.5 text-[11px] text-foreground/55">
            <Loader2 className="h-3 w-3 animate-spin" aria-hidden />
            {t("avatar.loadingUsage")}
          </div>
        )}
        {usage.kind === "loaded" && (
          <div className="px-3 pb-2.5">
            <UsageMeterCompact summary={usage.summary} />
          </div>
        )}

        <DropdownMenuSeparator />

        <DropdownMenuItem asChild>
          <Link href={LOOKUP_HOME_PATH} className="text-[15px]">
            {LOOKUP_PRODUCT_NAME}
          </Link>
        </DropdownMenuItem>

        <DropdownMenuSeparator />

        <div className="px-3 py-2">
          <div className="mb-1.5 text-[11px] uppercase tracking-widest text-foreground/50">
            Appearance
          </div>
          <ThemeToggle className="w-full justify-stretch [&>button]:flex-1" />
        </div>

        <DropdownMenuSeparator />

        <DropdownMenuItem asChild>
          <Link
            href={LOOKUP_ACCOUNT_SETTINGS_PATH}
            className="flex items-center justify-between gap-2 text-[13px] text-foreground/70"
          >
            <span>{t("avatar.language")}</span>
            <span className="text-foreground/55">{LOCALE_LABEL[locale]}</span>
          </Link>
        </DropdownMenuItem>

        <DropdownMenuSeparator />

        <DropdownMenuItem asChild>
          <Link href={LOOKUP_ACCOUNT_PATH} className="flex items-center gap-2 text-[15px]">
            <UserCog className="h-3.5 w-3.5 text-foreground/70" />
            {t("avatar.account")}
          </Link>
        </DropdownMenuItem>

        {/*
          Gate only on the session claim — DEMO_LOGIN_* / ENTERPRISE_APP_* are
          server env vars and are undefined in the client bundle, so checking
          them here hid the menu even when the account was flagged. Mint +
          authorizeDemoPersonaLogin still enforce access on the server.
        */}
        {session?.canAccessDemoLogin === true ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuLabel className="px-3 py-1 text-[11px] uppercase tracking-widest text-foreground/50">
              Enterprise demo
            </DropdownMenuLabel>
            <DropdownMenuItem
              className="flex items-center gap-2 text-[15px]"
              onSelect={(event) => {
                event.preventDefault();
                void (async () => {
                  const { proof } = await ideMintDemoSwitchProofAction(DEFAULT_DEMO_USER_ID);
                  const result = await signIn("demo", {
                    userId: DEFAULT_DEMO_USER_ID,
                    proof,
                    redirect: false,
                  });
                  if (result?.ok) window.location.assign("/home");
                })();
              }}
            >
              Open as Priya (Acme)
            </DropdownMenuItem>
            <DropdownMenuItem
              className="flex items-center gap-2 text-[15px]"
              onSelect={(event) => {
                event.preventDefault();
                void (async () => {
                  const { proof } = await ideMintDemoSwitchProofAction(DEFAULT_DEMO_ADMIN_ID);
                  const result = await signIn("demo", {
                    userId: DEFAULT_DEMO_ADMIN_ID,
                    proof,
                    redirect: false,
                  });
                  if (result?.ok) window.location.assign("/home");
                })();
              }}
            >
              Open as Kira (Acme)
            </DropdownMenuItem>
          </>
        ) : null}

        <DropdownMenuSeparator />

        <DropdownMenuItem
          onSelect={(e) => {
            e.preventDefault();
            trackLookupSignOut();
            void signOut({ callbackUrl: buildLookupLoginUrl(undefined, { signedOut: true }) });
          }}
          className="flex items-center gap-2 text-[15px] text-foreground"
        >
          <LogOut className="h-3.5 w-3.5" />
          {t("avatar.signOut")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
