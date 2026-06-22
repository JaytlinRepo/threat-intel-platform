// Bootstrap IOCs for first integration sync when the tenant inventory is still empty.
// Lets analysts test a live VirusTotal pull without submitting records first.

import { REF } from "./reference-iocs";
import type { IndicatorType, IntegrationKind } from "./types";

export const INTEGRATION_BOOTSTRAP_IOCS: Array<{ type: IndicatorType; value: string }> = [
  { type: "ip", value: REF.apt29C2 },
  { type: "domain", value: REF.nobeliumPhishDomain },
];

/** Inventory targets for connector pull — uses bootstrap demo IOCs only when allowed and empty. */
export function syncInventoryForPull(
  inventory: Array<{ type: IndicatorType; value: string }>,
  kind: IntegrationKind
): Array<{ type: IndicatorType; value: string }> {
  if (inventory.length > 0) return inventory;
  if (kind === "virustotal") return [...INTEGRATION_BOOTSTRAP_IOCS];
  return inventory;
}
