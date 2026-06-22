import { describe, expect, it } from "vitest";
import { syncInventoryForPull } from "@/lib/integration-bootstrap-iocs";
import { REF } from "@/lib/reference-iocs";

describe("syncInventoryForPull", () => {
  it("returns bootstrap IOCs for empty virustotal inventory", () => {
    const targets = syncInventoryForPull([], "virustotal");
    expect(targets.map((t) => t.value)).toEqual([REF.apt29C2, REF.nobeliumPhishDomain]);
  });

  it("keeps existing inventory for virustotal", () => {
    const targets = syncInventoryForPull([{ type: "ip", value: "203.0.113.1" }], "virustotal");
    expect(targets).toHaveLength(1);
    expect(targets[0].value).toBe("203.0.113.1");
  });

  it("does not bootstrap non-vt kinds", () => {
    expect(syncInventoryForPull([], "greynoise")).toEqual([]);
  });
});
