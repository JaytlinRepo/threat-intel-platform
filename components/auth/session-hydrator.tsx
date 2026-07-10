"use client";

import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { resolveSessionProductKindAction } from "@/app/login/actions";
import { useStore } from "@/lib/store";
import { isEnterpriseAppPath, isLookupPath, LOOKUP_HOME_PATH } from "@/lib/lookup-product";
import type { Role, User } from "@/lib/types";

function displayNameFromSession(session: {
  user?: { name?: string | null; email?: string | null } | null;
}): string {
  const name = session.user?.name?.trim();
  if (name) return name;
  const email = session.user?.email?.trim();
  if (email) return email.split("@")[0] || email;
  return "Account";
}

function upsertSessionUser(input: {
  userId: string;
  role?: Role;
  tenantId?: string;
  email?: string | null;
  fullName: string;
}) {
  const state = useStore.getState();
  const existing = state.users.find((u) => u.id === input.userId);
  if (existing) {
    const patch: Partial<User> = {};
    if (input.fullName && existing.fullName !== input.fullName) patch.fullName = input.fullName;
    if (input.email && existing.email !== input.email) patch.email = input.email;
    if (input.role && existing.role !== input.role) patch.role = input.role;
    if (input.tenantId && existing.tenantId !== input.tenantId) patch.tenantId = input.tenantId;
    if (Object.keys(patch).length > 0) {
      useStore.setState({
        users: state.users.map((u) => (u.id === input.userId ? { ...u, ...patch } : u)),
      });
    }
    state.setCurrentUser(input.userId);
    return;
  }

  const isAdmin = input.role === "admin";
  const stub: User = {
    id: input.userId,
    fullName: input.fullName,
    email: input.email?.trim() || "",
    role: input.role ?? "user",
    team: "",
    canRead: true,
    // Match platform defaults: edit on until persistence says otherwise; submit is admin-only by default.
    canEdit: true,
    canSubmitIndicators: isAdmin,
    tenantId: input.tenantId,
  };
  useStore.setState({
    users: [...state.users.filter((u) => u.id !== input.userId), stub],
    currentUserId: input.userId,
    currentTenantId: input.tenantId ?? state.currentTenantId,
  });
}

/** Map NextAuth session → Zustand current user + bounce Lookup tenants off enterprise. */
export function SessionHydrator() {
  const { data: session, status } = useSession();
  const surfaceChecked = useRef<string | null>(null);
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    if (status !== "authenticated" || !session?.userId) {
      surfaceChecked.current = null;
      return;
    }

    upsertSessionUser({
      userId: session.userId,
      role: session.role,
      tenantId: session.tenantId,
      email: session.user?.email,
      fullName: displayNameFromSession(session),
    });

    if (!pathname || isLookupPath(pathname) || pathname.startsWith("/api/")) return;
    if (!isEnterpriseAppPath(pathname)) return;

    if (session.productKind === "analyst_ide") {
      router.replace(LOOKUP_HOME_PATH);
      return;
    }
    if (session.productKind === "enterprise") return;

    const checkKey = session.userId;
    if (surfaceChecked.current === checkKey) return;
    surfaceChecked.current = checkKey;

    let cancelled = false;
    void resolveSessionProductKindAction().then((kind) => {
      if (cancelled) return;
      if (kind === "analyst_ide") router.replace(LOOKUP_HOME_PATH);
    });
    return () => {
      cancelled = true;
    };
  }, [
    session?.userId,
    session?.tenantId,
    session?.productKind,
    session?.role,
    session?.user?.name,
    session?.user?.email,
    status,
    pathname,
    router,
  ]);

  return null;
}
