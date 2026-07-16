import { cn } from "@/lib/utils";

/** Placeholder while a bulk lookup batch is enriching. */
export function LookupBulkSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn("mx-auto w-full max-w-5xl animate-pulse space-y-5", className)} aria-hidden>
      <div className="space-y-2">
        <div className="h-5 w-36 rounded bg-foreground/[0.08]" />
        <div className="h-4 w-56 rounded bg-foreground/[0.06] dark:bg-black/40" />
      </div>
      <div className="flex gap-2">
        <div className="h-7 w-14 rounded-md bg-foreground/[0.05] dark:bg-black/30" />
        <div className="h-7 w-20 rounded-md bg-foreground/[0.05] dark:bg-black/30" />
        <div className="h-7 w-16 rounded-md bg-foreground/[0.05] dark:bg-black/30" />
      </div>
      <div className="overflow-hidden rounded-xl border border-white/[0.06]">
        {Array.from({ length: 5 }).map((_, index) => (
          <div
            key={index}
            className="grid gap-3 border-b border-white/[0.05] px-3 py-3 last:border-b-0 md:grid-cols-[2.5rem_minmax(0,1fr)_5.5rem_minmax(0,1.4fr)_5rem]"
          >
            <div className="h-3 w-4 rounded bg-foreground/[0.06] dark:bg-black/40" />
            <div className="space-y-2">
              <div className="h-3 w-16 rounded bg-foreground/[0.06] dark:bg-black/40" />
              <div className="h-4 w-full max-w-sm rounded bg-foreground/[0.08]" />
            </div>
            <div className="hidden h-6 w-14 rounded bg-foreground/[0.06] dark:bg-black/40 md:block" />
            <div className="hidden h-4 w-full rounded bg-foreground/[0.05] dark:bg-black/30 md:block" />
            <div className="hidden h-7 w-14 justify-self-end rounded bg-foreground/[0.05] dark:bg-black/30 md:block" />
          </div>
        ))}
      </div>
    </div>
  );
}
