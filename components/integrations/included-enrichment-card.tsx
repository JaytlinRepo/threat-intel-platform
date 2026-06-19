import { Globe2 } from "lucide-react";
import {
  getCatalogEntry,
  PLATFORM_ENRICHMENT_KINDS,
} from "@/lib/integration-catalog";

export function IncludedEnrichmentCard() {
  const vendors = PLATFORM_ENRICHMENT_KINDS.map((kind) => getCatalogEntry(kind)?.displayName ?? kind);

  return (
    <section className="rounded-xl border border-[hsl(var(--brand-cyan))]/25 bg-[hsl(var(--brand-cyan))]/5 p-5">
      <div className="flex items-start gap-3">
        <Globe2 className="mt-0.5 h-5 w-5 shrink-0 text-[hsl(var(--brand-cyan))]" />
        <div>
          <h3 className="text-[15px] font-medium text-[#D6D8D8]">Vendor enrichment included</h3>
          <p className="mt-1.5 max-w-2xl text-[14px] leading-relaxed text-[#D6D8D8]/75">
            External threat intelligence ({vendors.join(", ")}) is provided by the platform.
            Open any indicator to see vendor context — no API keys or connector setup required.
            Results are drawn from the shared enrichment library when available.
          </p>
        </div>
      </div>
    </section>
  );
}
