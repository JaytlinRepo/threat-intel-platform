"use client";
import { useStore } from "@/lib/store";
import { Badge } from "@/components/ui/badge";
import { relativeTime } from "@/lib/utils";
import { Lock } from "lucide-react";

export default function AuditPage() {
  const audit = useStore((s) => s.audit);
  const users = useStore((s) => s.users);

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <section className="flex flex-wrap items-center justify-between gap-4">
        <div className="text-[11px] uppercase tracking-[0.18em] text-neutral-500">
          Audit log · {audit.length} entries
        </div>
        <div className="inline-flex items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-[11px] text-emerald-700">
          <Lock className="h-3 w-3" />
          Customer-owned · tamper-evident
        </div>
      </section>

      <section className="overflow-hidden rounded-xl border border-neutral-200 bg-white">
        <div className="grid grid-cols-[140px_220px_160px_2fr_1fr] gap-4 border-b border-neutral-200 bg-neutral-50/60 px-5 py-3 text-[10px] uppercase tracking-[0.18em] text-neutral-500">
          <div>When</div>
          <div>Actor</div>
          <div>Action</div>
          <div>Resource</div>
          <div>Justification</div>
        </div>
        <ul className="divide-y divide-neutral-100">
          {audit.map((a) => {
            const u = users.find((x) => x.id === a.actorId);
            return (
              <li
                key={a.id}
                className="grid grid-cols-[140px_220px_160px_2fr_1fr] gap-4 items-start px-5 py-3.5 text-[12.5px]"
              >
                <span className="text-neutral-500">{relativeTime(a.at)}</span>
                <div className="min-w-0">
                  <div className="font-medium text-neutral-900 truncate">
                    {u?.fullName ?? a.actorId}
                  </div>
                  <Badge variant="outline" className="mt-1 text-[10px] uppercase tracking-widest">
                    {a.actorKind.replace("_", " ")}
                  </Badge>
                </div>
                <span className="font-mono text-[12px] text-neutral-900">{a.action}</span>
                <span className="font-mono text-[12px] text-neutral-600 break-all">
                  {a.resourceKind}/{a.resourceId}
                </span>
                <span className="text-neutral-500">{a.justification ?? "—"}</span>
              </li>
            );
          })}
          {audit.length === 0 && (
            <li className="px-5 py-16 text-center text-[13px] text-neutral-500">
              No audit entries.
            </li>
          )}
        </ul>
      </section>
    </div>
  );
}
