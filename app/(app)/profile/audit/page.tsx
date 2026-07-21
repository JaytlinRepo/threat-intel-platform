"use client";
import { useMemo } from "react";
import { useStore } from "@/lib/store";
import { Badge } from "@/components/ui/badge";
import { relativeTime } from "@/lib/utils";
import { ProfileAdminDenied, PROFILE_ADMIN_ONLY_MESSAGE } from "@/components/profile/profile-detail-shared";
import { useIsAdmin } from "@/components/profile/use-current-user";
import { TooltipInfo } from "@/components/ui/tooltip-info";
import { Lock } from "lucide-react";

const AUDIT_DISPLAY_LIMIT = 100;

export default function ProfileAudit() {
  const isAdmin = useIsAdmin();
  const audit = useStore((s) => s.audit);
  const users = useStore((s) => s.users);
  const usersById = useMemo(() => new Map(users.map((u) => [u.id, u])), [users]);
  const visibleAudit = useMemo(() => audit.slice(0, AUDIT_DISPLAY_LIMIT), [audit]);

  if (!isAdmin) {
    return <ProfileAdminDenied message={PROFILE_ADMIN_ONLY_MESSAGE} />;
  }

  return (
    <div className="space-y-4">
      <header>
        <div className="flex items-center gap-2">
          <h2 className="text-[18px] font-medium tracking-tight text-foreground">Audit log</h2>
          <TooltipInfo>
            Every action that affects data state is logged immutably.
          </TooltipInfo>
        </div>
      </header>

      <div className="flex items-center justify-end gap-3">
        {audit.length > AUDIT_DISPLAY_LIMIT ? (
          <span className="text-[13px] text-foreground/70">
            Showing {visibleAudit.length} of {audit.length}
          </span>
        ) : null}
        <span className="inline-flex items-center gap-1 text-[13px] text-emerald-700">
          <Lock className="h-3 w-3" /> Customer-owned · tamper-evident
        </span>
      </div>

      <div className="overflow-x-auto rounded-xl border border-foreground/10 bg-card">
        <div className="grid grid-cols-[120px_180px_140px_1.5fr_1fr] gap-3 border-b border-foreground/10 bg-foreground/[0.03] px-5 py-3 text-[12px] uppercase tracking-[0.18em] text-foreground/70">
          <div>When</div>
          <div>Actor</div>
          <div>Action</div>
          <div>Resource</div>
          <div>Justification</div>
        </div>
        <ul className="divide-y divide-foreground/[0.06]">
          {visibleAudit.map((a) => {
            const u = usersById.get(a.actorId);
            return (
              <li
                key={a.id}
                className="grid grid-cols-[120px_180px_140px_1.5fr_1fr] gap-3 items-start px-5 py-2.5 text-[14px]"
              >
                <span className="text-foreground/70">{relativeTime(a.at)}</span>
                <div className="min-w-0">
                  <div className="font-medium text-foreground truncate">{u?.fullName ?? a.actorId}</div>
                  <Badge variant="outline" className="text-[11px] uppercase tracking-widest">
                    {a.actorKind.replace("_", " ")}
                  </Badge>
                </div>
                <span className="font-mono text-[13px] text-foreground">{a.action}</span>
                <span className="font-mono text-[13px] text-foreground/80 truncate">
                  {a.resourceKind}/{a.resourceId}
                </span>
                <span className="text-foreground/70">{a.justification ?? "—"}</span>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
