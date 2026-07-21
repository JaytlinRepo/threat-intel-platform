/**
 * Map vendor-native bypass / failure codes onto the platform BypassCause taxonomy
 * using the integration's bypassCauseMapping (seeded / admin-configured).
 *
 * Unmapped vendor codes return undefined — never invent control_failure. An
 * honest gap beats a confident wrong bucket (see docs/decisions.md §34).
 */

import type { BypassCause } from "@/lib/types";

const PLATFORM_BYPASS_CAUSES = new Set<BypassCause>([
  "deployment_failure",
  "coverage_gap",
  "timing_gap",
  "control_failure",
  "policy_override",
  "not_applicable",
]);

function normalizeNativeKey(native: string): string {
  return native.trim().toLowerCase().replace(/\s+/g, "_");
}

/**
 * Resolve a vendor-native bypass string to a platform BypassCause.
 * Prefer exact mapping keys, then normalized keys, then a direct taxonomy match.
 * Unmapped vendor codes return undefined (charted as uncategorized).
 */
export function mapNativeBypassCause(
  native: string | undefined,
  mapping: Record<string, BypassCause> | undefined
): BypassCause | undefined {
  if (!native?.trim()) return undefined;
  const raw = native.trim();
  const normalized = normalizeNativeKey(raw);

  if (mapping) {
    if (mapping[raw]) return mapping[raw];
    if (mapping[normalized]) return mapping[normalized];
    for (const [key, cause] of Object.entries(mapping)) {
      if (normalizeNativeKey(key) === normalized) return cause;
    }
  }

  if (PLATFORM_BYPASS_CAUSES.has(normalized as BypassCause)) {
    return normalized as BypassCause;
  }

  return undefined;
}
