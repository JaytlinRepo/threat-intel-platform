"use client";
import { useStore } from "@/lib/store";
import { Badge } from "@/components/ui/badge";

export default function IRsPage() {
  const irs = useStore((s) => s.intelligenceRequirements);
  const users = useStore((s) => s.users);

  const active = irs.filter((i) => i.active);
  const inactive = irs.filter((i) => !i.active);

  return (
    <div className="mx-auto max-w-7xl space-y-10">
      <section>
        <div className="text-[11px] uppercase tracking-[0.18em] text-neutral-500">
          Active · {active.length}
        </div>
        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
          {active.map((ir) => (
            <IRCard key={ir.id} ir={ir} users={users} />
          ))}
        </div>
      </section>

      {inactive.length > 0 && (
        <section>
          <div className="text-[11px] uppercase tracking-[0.18em] text-neutral-500">
            Inactive · {inactive.length}
          </div>
          <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
            {inactive.map((ir) => (
              <IRCard key={ir.id} ir={ir} users={users} muted />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function IRCard({
  ir,
  users,
  muted = false,
}: {
  ir: ReturnType<typeof useStore.getState>["intelligenceRequirements"][number];
  users: ReturnType<typeof useStore.getState>["users"];
  muted?: boolean;
}) {
  const owner = users.find((u) => u.id === ir.owner);
  return (
    <div
      className={
        muted
          ? "rounded-xl border border-neutral-200 bg-neutral-50/60 p-6"
          : "rounded-xl border border-neutral-200 bg-white p-6"
      }
    >
      <div className="flex items-start justify-between gap-3">
        <h3 className="text-[16px] font-semibold tracking-tight text-neutral-900">{ir.pir}</h3>
        <Badge
          variant={ir.priority === "p0" ? "destructive" : ir.priority === "p1" ? "default" : "outline"}
          className="text-[10px] uppercase tracking-widest"
        >
          {ir.priority}
        </Badge>
      </div>
      <p className="mt-3 text-[13px] leading-relaxed text-neutral-600">{ir.description}</p>
      <div className="mt-4 flex items-center gap-2 text-[11px] text-neutral-500">
        <span>Owner</span>
        <span className="text-neutral-700">{owner?.fullName ?? "—"}</span>
        <span className="text-neutral-300">·</span>
        <span>{ir.active ? "Active" : "Inactive"}</span>
      </div>
    </div>
  );
}
