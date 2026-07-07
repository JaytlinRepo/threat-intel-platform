import { inferIndicatorType } from "@/lib/bulk-submit";
import { normalizeIndicatorValue } from "@/lib/indicator-normalize";
import { matchesType } from "@/lib/validation";
import type { IndicatorType } from "@/lib/types";

export function parseLookupInput(
  raw: string,
  explicitType?: IndicatorType
): { type: IndicatorType; value: string } {
  const trimmed = raw.trim();
  const inferred = explicitType ?? inferIndicatorType(trimmed);
  if (!inferred) {
    throw new Error("Could not determine indicator type — use IP, domain, URL, hash, or email");
  }
  const value = normalizeIndicatorValue(inferred, trimmed);
  if (!matchesType(inferred, value)) {
    throw new Error(`Value is not a valid ${inferred.replace(/_/g, " ")}`);
  }
  return { type: inferred, value };
}

/** Count how many bulk rows would bill a lookup (new normalized values only). */
export function countChargeableLookupInputs(
  rawValues: string[],
  existingNormalized: ReadonlySet<string>
): number {
  const seen = new Set<string>();
  let chargeable = 0;
  for (const raw of rawValues) {
    const { value } = parseLookupInput(raw);
    if (seen.has(value)) continue;
    seen.add(value);
    if (!existingNormalized.has(value)) chargeable += 1;
  }
  return chargeable;
}

export function shouldRunLookupEnrichment(input: {
  hasExistingSession: boolean;
  refresh: boolean;
  needsRecovery?: boolean;
}): boolean {
  if (!input.hasExistingSession) return true;
  return input.refresh || Boolean(input.needsRecovery);
}
