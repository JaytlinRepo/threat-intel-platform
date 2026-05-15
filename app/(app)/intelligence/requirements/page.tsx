"use client";
import { useStore } from "@/lib/store";
import { Badge } from "@/components/ui/badge";

// Intelligence requirements — first-class objects (§3.1) that drive ingestion
// priority, enrichment depth, triage ranking, and dashboard relevance.
export default function RequirementsTab() {
  const irs = useStore((s) => s.intelligenceRequirements);
  const users = useStore((s) => s.users);

  return (
    <div className="space-y-5">
      <p className="text-[15px] text-[#D6D8D8]/70 max-w-2xl">
        First-class objects (§3.1). Drive ingestion priority, enrichment depth, and relevance
        ranking on the Live dashboard. Every indicator surfaced as a priority traces back to one
        of these requirements.
      </p>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {irs.map((ir) => {
          const owner = users.find((u) => u.id === ir.owner);
          return (
            <div key={ir.id} className="rounded-xl border border-white/10 bg-card p-5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[15px] font-medium tracking-tight text-[#D6D8D8]">{ir.pir}</h3>
                <Badge
                  variant={ir.priority === "p0" ? "destructive" : ir.priority === "p1" ? "default" : "outline"}
                  className="text-[12px] uppercase tracking-widest"
                >
                  {ir.priority}
                </Badge>
              </div>
              <p className="mt-2 text-[15px] leading-relaxed text-[#D6D8D8]/80">{ir.description}</p>
              <div className="mt-3 flex items-center justify-between text-[13px] text-[#D6D8D8]/70">
                <span>Owner: {owner?.fullName ?? "—"}</span>
                <Badge variant="outline" className="text-[12px]">
                  {ir.active ? "Active" : "Inactive"}
                </Badge>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
