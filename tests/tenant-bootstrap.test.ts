import { describe, expect, it } from "vitest";
import { createEmptyTenantData } from "@/lib/tenant-bootstrap";
import { createDemoTenantData } from "@/lib/tenant-demo";
import {
  createIntegrationFromCatalog,
  customerConnectorCatalogEntries,
  getCatalogEntry,
  isKindAdapterWired,
  PLATFORM_ENRICHMENT_KINDS,
  sourceIdForKind,
} from "@/lib/integration-catalog";
import { useStore } from "@/lib/store";

describe("tenant bootstrap", () => {
  it("empty tenant has no intel or connectors", () => {
    const empty = createEmptyTenantData();
    expect(empty.indicators).toHaveLength(0);
    expect(empty.integrations).toHaveLength(0);
    expect(empty.cases).toHaveLength(0);
    expect(empty.users.length).toBeGreaterThan(0);
    expect(empty.intelligenceRequirements).toHaveLength(0);
  });

  it("demo tenant includes sample intel", () => {
    const demo = createDemoTenantData();
    expect(demo.indicators.length).toBeGreaterThan(0);
    expect(demo.integrations.length).toBeGreaterThan(0);
  });

  it("rebases demo indicator timestamps so the Live dashboard stays fresh", () => {
    const demo = createDemoTenantData();
    const newest = Math.max(...demo.indicators.map((i) => Date.parse(i.createdAt)));
    expect(Date.now() - newest).toBeLessThan(5 * 60_000);
  });
});

describe("integration catalog", () => {
  it("maps virustotal to src_vt", () => {
    expect(sourceIdForKind("virustotal")).toBe("src_vt");
  });

  it("creates a connected integration row", () => {
    const entry = getCatalogEntry("virustotal")!;
    const row = createIntegrationFromCatalog(entry, "u_kira", { authConfigured: true });
    expect(row.authConfigured).toBe(true);
    expect(row.pullCount24h).toBe(0);
  });

  it("marks splunk as wired", () => {
    expect(isKindAdapterWired("splunk_es")).toBe(true);
  });

  it("lists customer environment connectors in the UI catalog", () => {
    expect(customerConnectorCatalogEntries().map((e) => e.kind)).toEqual([
      "splunk_es",
      "defender_xdr",
      "crowdstrike_falcon",
      "microsoft_sentinel",
      "servicenow_cmdb",
    ]);
  });

  it("keeps platform enrichment kinds separate from customer connectors", () => {
    expect(PLATFORM_ENRICHMENT_KINDS).toEqual([
      "virustotal",
      "greynoise",
      "abuseipdb",
      "shodan",
      "alienvault_otx",
      "abuse_ch",
      "mandiant",
      "recorded_future",
      "misp",
      "rdap",
      "crt_sh",
      "openphish",
      "tor_exit",
      "google_safe_browsing",
      "circl_hashlookup",
      "hatching_triage",
    ]);
  });
});

describe("addIntegration store mutation", () => {
  it("appends a new connector row", () => {
    useStore.getState().resetToEmptyTenant();
    const before = useStore.getState().integrations.length;
    const row = useStore.getState().addIntegration({
      kind: "greynoise",
      authConfigured: true,
    });
    expect(useStore.getState().integrations.length).toBe(before + 1);
    expect(row.kind).toBe("greynoise");
    useStore.setState(createDemoTenantData());
  });
});
