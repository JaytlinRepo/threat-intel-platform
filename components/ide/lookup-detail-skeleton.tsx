import { cn } from "@/lib/utils";

/** Placeholder chrome while a lookup is enriching server-side. */
export function LookupDetailSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn("animate-pulse space-y-6", className)} aria-hidden>
      <div className="space-y-3">
        <div className="h-3 w-16 rounded bg-white/[0.08]" />
        <div className="h-7 w-4/5 max-w-xl rounded bg-white/[0.1]" />
        <div className="h-4 w-2/3 max-w-md rounded bg-white/[0.06]" />
      </div>
      <div className="flex gap-2">
        {["Overview", "Intelligence", "ATT&CK", "Reports"].map((label) => (
          <div
            key={label}
            className="h-8 w-24 rounded-md bg-white/[0.05]"
          />
        ))}
      </div>
      <div className="space-y-3 rounded-lg border border-white/[0.06] bg-white/[0.02] p-4">
        <div className="h-3 w-28 rounded bg-white/[0.08]" />
        <div className="h-4 w-full rounded bg-white/[0.06]" />
        <div className="h-4 w-11/12 rounded bg-white/[0.06]" />
        <div className="h-4 w-4/5 rounded bg-white/[0.05]" />
      </div>
      <div className="space-y-2">
        <div className="h-3 w-32 rounded bg-white/[0.08]" />
        <div className="h-20 w-full rounded-lg bg-white/[0.04]" />
      </div>
    </div>
  );
}
