"use client";

// Tenant Azure isolation / compute topology is platform-owner only.
// Old My account URL redirects; tenants are sent home.

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useCurrentUser } from "@/components/profile/use-current-user";
import { useOpsAccess } from "@/components/ops/use-ops-access";

export default function ProfileTenantRedirect() {
  const router = useRouter();
  const user = useCurrentUser();
  const { access, loading } = useOpsAccess(user?.id);

  useEffect(() => {
    if (!user || loading) return;
    if (access?.canAccessOps) {
      router.replace("/ops/tenant-infrastructure");
    } else {
      router.replace("/home");
    }
  }, [access, loading, router, user]);

  return (
    <div className="flex min-h-[30vh] items-center justify-center text-[14px] text-foreground/70">
      Redirecting…
    </div>
  );
}
