"use client";
import { useStore } from "@/lib/store";
import { Badge } from "@/components/ui/badge";
import { relativeTime } from "@/lib/utils";
import { ProfileAdminDenied, PROFILE_ADMIN_ONLY_MESSAGE } from "@/components/profile/profile-detail-shared";
import { useIsAdmin } from "@/components/profile/use-current-user";
import { Lock } from "lucide-react";

export default function ProfileAudit() {
  const isAdmin = useIsAdmin();
  const audit = useStore((s) => s.audit);
  const users = useStore((s) => s.users);

  if (!isAdmin) {
    return <ProfileAdminDenied message={PROFILE_ADMIN_ONLY_MESSAGE} />;
  }

  return (
    <div className="space-y-4">
      <header>
        <h2 className="text-[18px] font-medium tracking-tight text-[#D6D8D8]">Audit log</h2>
        <p className="mt-1 max-w-2xl text-[15px] text-[#D6D8D8]/70">
          Every action that affects data state is logged immutably. Events also mirror to your{" "}
          <a href="/profile/audit-destination" className="text-[hsl(var(--brand-cyan))] hover:underline">
            audit destination
          </a>
          .
        </p>
      </header>

      <div className="flex items-center justify-end">
        <span className="inline-flex items-center gap-1 text-[13px] text-emerald-700">
          <Lock className="h-3 w-3" /> Customer-owned · tamper-evident
        </span>
      </div>

      <div className="overflow-hidden rounded-xl border border-white/10 bg-card">
        <div className="grid grid-cols-[120px_180px_140px_1.5fr_1fr] gap-3 border-b border-white/10 bg-white/[0.03] px-5 py-3 text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
          <div>When</div>
          <div>Actor</div>
          <div>Action</div>
          <div>Resource</div>
          <div>Justification</div>
        </div>
        <ul className="divide-y divide-white/[0.06]">
          {audit.map((a) => {
            const u = users.find((x) => x.id === a.actorId);
            return (
              <li
                key={a.id}
                className="grid grid-cols-[120px_180px_140px_1.5fr_1fr] gap-3 items-start px-5 py-2.5 text-[14px]"
              >
                <span className="text-[#D6D8D8]/70">{relativeTime(a.at)}</span>
                <div className="min-w-0">
                  <div className="font-medium text-[#D6D8D8] truncate">{u?.fullName ?? a.actorId}</div>
                  <Badge variant="outline" className="text-[11px] uppercase tracking-widest">
                    {a.actorKind.replace("_", " ")}
                  </Badge>
                </div>
                <span className="font-mono text-[13px] text-[#D6D8D8]">{a.action}</span>
                <span className="font-mono text-[13px] text-[#D6D8D8]/80 truncate">
                  {a.resourceKind}/{a.resourceId}
                </span>
                <span className="text-[#D6D8D8]/70">{a.justification ?? "—"}</span>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
