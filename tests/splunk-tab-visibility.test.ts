import { describe, expect, it } from "vitest";
import {
  SPLUNK_TAB_ALWAYS_VISIBLE_FOR_TESTING,
  showSplunkQueryTab,
  splunkIntegrationsForQuery,
} from "@/lib/integrations/splunk-tab-visibility";
import type { Integration } from "@/lib/types";

const splunkIntegration: Integration = {
  id: "int_splunk",
  kind: "splunk_es",
  category: "detection_response",
  displayName: "Splunk ES",
  vendor: "Splunk",
  status: "healthy",
  authConfigured: true,
  pushCount24h: 0,
  pullCount24h: 0,
  errorCount24h: 0,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  createdBy: "u_kira",
};

describe("splunkIntegrationsForQuery", () => {
  it("includes configured, active Splunk ES connectors", () => {
    expect(splunkIntegrationsForQuery([splunkIntegration])).toHaveLength(1);
  });

  it("excludes paused or unconfigured Splunk ES connectors", () => {
    expect(
      splunkIntegrationsForQuery([
        { ...splunkIntegration, status: "paused" },
        { ...splunkIntegration, authConfigured: false },
      ])
    ).toHaveLength(0);
  });
});

describe("showSplunkQueryTab", () => {
  it("requires indicator.read", () => {
    expect(showSplunkQueryTab("user", [splunkIntegration])).toBe(
      SPLUNK_TAB_ALWAYS_VISIBLE_FOR_TESTING
    );
  });

  it("honors the testing override for visibility without an integration", () => {
    if (SPLUNK_TAB_ALWAYS_VISIBLE_FOR_TESTING) {
      expect(showSplunkQueryTab("admin", [])).toBe(true);
    } else {
      expect(showSplunkQueryTab("admin", [])).toBe(false);
      expect(showSplunkQueryTab("admin", [splunkIntegration])).toBe(true);
    }
  });
});
