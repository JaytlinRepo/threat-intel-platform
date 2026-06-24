"use client";

export function IndicatorSnapshotStrip({
  evidenceCount,
  totalObservations,
}: {
  evidenceCount: number;
  totalObservations: number;
}) {
  const items: Array<{ label: string; value: string }> = [
    {
      label: "Evidence",
      value:
        evidenceCount === 0
          ? "None yet"
          : `${evidenceCount} item${evidenceCount === 1 ? "" : "s"}`,
    },
  ];

  if (totalObservations > 0) {
    items.push({
      label: "Telemetry (60d)",
      value: `${totalObservations} event${totalObservations === 1 ? "" : "s"}`,
    });
  }

  return (
    <div className="flex flex-wrap gap-x-6 gap-y-2 rounded-lg border border-white/10 bg-white/[0.02] px-4 py-3">
      {items.map((item) => (
        <div key={item.label} className="min-w-0">
          <div className="text-[10px] uppercase tracking-widest text-[#D6D8D8]/50">{item.label}</div>
          <div className="mt-0.5 text-[13px] text-[#D6D8D8]/90">{item.value}</div>
        </div>
      ))}
    </div>
  );
}
