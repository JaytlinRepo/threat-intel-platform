"use client";
import Link from "next/link";
import { useStore } from "@/lib/store";
import { Badge } from "@/components/ui/badge";
import { relativeTime } from "@/lib/utils";
import { Briefcase } from "lucide-react";

export default function CasesPage() {
  const { cases, users, indicators } = useStore();

  const open = cases.filter((c) => !c.status.startsWith("closed"));
  const closed = cases.filter((c) => c.status.startsWith("closed"));

  return (
    <div className="mx-auto max-w-7xl space-y-10">
      <section>
        <div className="text-[11px] uppercase tracking-[0.18em] text-neutral-500">
          Open · {open.length}
        </div>
        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
          {open.map((c) => (
            <CaseCard key={c.id} c={c} users={users} indicators={indicators} />
          ))}
          {open.length === 0 && (
            <div className="md:col-span-2 rounded-xl border border-dashed border-neutral-300 bg-neutral-50/60 p-10 text-center">
              <Briefcase className="mx-auto h-6 w-6 text-neutral-400" />
              <div className="mt-3 text-[14px] font-medium text-neutral-900">No open cases.</div>
              <p className="mx-auto mt-2 max-w-md text-[13px] text-neutral-500">
                Create a case from any indicator or triage row when the work warrants a tracked
                investigation.
              </p>
            </div>
          )}
        </div>
      </section>

      {closed.length > 0 && (
        <section>
          <div className="text-[11px] uppercase tracking-[0.18em] text-neutral-500">
            Closed · {closed.length}
          </div>
          <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
            {closed.map((c) => (
              <CaseCard key={c.id} c={c} users={users} indicators={indicators} muted />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function CaseCard({
  c,
  users,
  indicators,
  muted = false,
}: {
  c: ReturnType<typeof useStore.getState>["cases"][number];
  users: ReturnType<typeof useStore.getState>["users"];
  indicators: ReturnType<typeof useStore.getState>["indicators"];
  muted?: boolean;
}) {
  const owner = users.find((u) => u.id === c.assignedTo);
  const indicatorsOnCase = indicators.filter((i) => c.indicatorIds.includes(i.id));
  return (
    <Link
      href={`/cases/${c.id}`}
      className={
        muted
          ? "block rounded-xl border border-neutral-200 bg-neutral-50/60 p-6 hover:bg-white transition-colors"
          : "block rounded-xl border border-neutral-200 bg-white p-6 hover:border-neutral-300 transition-colors"
      }
    >
      <div className="flex items-start justify-between gap-3">
        <h3 className="text-[16px] font-semibold tracking-tight text-neutral-900">{c.title}</h3>
        <Badge
          variant={c.status === "closed_confirmed" ? "secondary" : c.status === "in_progress" ? "default" : "outline"}
          className="text-[10px] uppercase tracking-widest shrink-0"
        >
          {c.status.replace(/_/g, " ")}
        </Badge>
      </div>
      <p className="mt-2 text-[13px] leading-relaxed text-neutral-600 line-clamp-2">{c.summary}</p>
      <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-neutral-500">
        <span className="text-neutral-700">{owner?.fullName ?? "—"}</span>
        <span className="text-neutral-300">·</span>
        <span className="font-mono tabular-nums text-neutral-900">{indicatorsOnCase.length}</span>
        <span className="text-neutral-300">·</span>
        <span>{relativeTime(c.createdAt)}</span>
      </div>
      {indicatorsOnCase.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-1.5">
          {indicatorsOnCase.slice(0, 4).map((i) => (
            <span
              key={i.id}
              className="font-mono text-[11px] text-neutral-600 rounded-md border border-neutral-200 bg-neutral-50 px-2 py-0.5"
            >
              {i.value.length > 24 ? i.value.slice(0, 22) + "…" : i.value}
            </span>
          ))}
          {indicatorsOnCase.length > 4 && (
            <span className="text-[11px] text-neutral-500 self-center">
              +{indicatorsOnCase.length - 4} more
            </span>
          )}
        </div>
      )}
    </Link>
  );
}
