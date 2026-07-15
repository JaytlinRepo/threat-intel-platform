"use client";

// Audit destination is a platform-owner concern. Tenant users who hit the old
// URL are sent home; platform operators are sent to the ops surface.

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useCurrentUser } from "@/components/profile/use-current-user";
import { useOpsAccess } from "@/components/ops/use-ops-access";

export default function AuditDestinationRedirect() {
  const router = useRouter();
  const user = useCurrentUser();
  const { access, loading } = useOpsAccess(user?.id);

  useEffect(() => {
    if (!user || loading) return;
    if (access?.canAccessOps) {
      router.replace("/ops/audit-destination");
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
