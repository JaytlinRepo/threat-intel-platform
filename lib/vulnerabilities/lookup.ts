import { normalizeCveId } from "@/lib/platform-feeds/cve-id";

export function vulnerabilityLookupKey(cveId: string): string {
  return normalizeCveId(cveId);
}
