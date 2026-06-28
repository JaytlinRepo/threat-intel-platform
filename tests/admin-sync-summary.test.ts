import { describe, expect, it } from "vitest";
import { adminLastSyncLine } from "@/lib/integrations/admin-sync-summary";
import type { IntegrationSyncEvent } from "@/lib/types";

describe("adminLastSyncLine", () => {
  const events: IntegrationSyncEvent[] = [
    {
      id: "sync_1",
      integrationId: "int_a",
      at: new Date(Date.now() - 3_600_000).toISOString(),
      direction: "pull",
      outcome: "success",
      durationMs: 1200,
      recordCount: 42,
    },
    {
      id: "sync_2",
      integrationId: "int_b",
      at: new Date(Date.now() - 1_800_000).toISOString(),
      direction: "push",
      outcome: "failure",
      durationMs: 400,
      errorMessage: "timeout",
    },
  ];

  it("formats the latest sync for an integration", () => {
    const line = adminLastSyncLine("int_a", events);
    expect(line).toContain("Pull");
    expect(line).toContain("42");
  });

  it("surfaces failure without error text", () => {
    const line = adminLastSyncLine("int_b", events);
    expect(line).toContain("failed");
    expect(line).toContain("Push");
    expect(line?.toLowerCase()).not.toContain("timeout");
  });

  it("returns null when no events exist", () => {
    expect(adminLastSyncLine("int_missing", events)).toBeNull();
  });
});
