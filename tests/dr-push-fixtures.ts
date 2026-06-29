import type { Integration } from "@/lib/types";

export function makeIntegration(over: Partial<Integration> = {}): Integration {
  return {
    id: "int_test",
    kind: "panorama",
    category: "detection_response",
    displayName: "Panorama",
    vendor: "Palo Alto Networks",
    status: "healthy",
    authConfigured: true,
    pushCount24h: 0,
    pullCount24h: 0,
    errorCount24h: 0,
    ...over,
  };
}
