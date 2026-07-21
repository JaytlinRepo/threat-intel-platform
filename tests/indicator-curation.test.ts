import { beforeEach, describe, expect, it } from "vitest";
import {
  normalizeIndicatorTag,
  parseIndicatorTagsInput,
} from "@/lib/indicator-curation";
import { useStore } from "@/lib/store";

describe("indicator-curation", () => {
  it("normalizes tags to lowercase hyphenated tokens", () => {
    expect(normalizeIndicatorTag("  APT29  ")).toBe("apt29");
    expect(normalizeIndicatorTag("C2 Beacon")).toBe("c2-beacon");
    expect(normalizeIndicatorTag("foo@bar!")).toBe("foobar");
    expect(normalizeIndicatorTag("tlp:amber")).toBe("tlp-amber");
    expect(normalizeIndicatorTag("actor:APT29")).toBe("actor-apt29");
    expect(normalizeIndicatorTag("rf:very-critical")).toBe("rf-very-critical");
  });

  it("parses comma and newline separated tag input", () => {
    expect(parseIndicatorTagsInput("apt29, c2-beacon\nc2-beacon")).toEqual([
      "apt29",
      "c2-beacon",
    ]);
  });
});

describe("updateIndicator", () => {
  beforeEach(async () => {
    await useStore.getState().loadDemoDataset();
  });

  it("updates description and tags with audit entry", () => {
    const beforeAudit = useStore.getState().audit.length;
    useStore.getState().updateIndicator("ind_001", {
      description: "Custom analyst description.",
      tags: ["apt29", "beacon"],
    });

    const updated = useStore.getState().indicators.find((i) => i.id === "ind_001");
    expect(updated?.description).toBe("Custom analyst description.");
    expect(updated?.tags).toEqual(["apt29", "beacon"]);

    const audit = useStore.getState().audit;
    expect(audit.length).toBe(beforeAudit + 1);
    expect(audit[0].action).toBe("indicator.update");
    expect(audit[0].resourceId).toBe("ind_001");
  });

  it("clears empty description to undefined", () => {
    useStore.getState().updateIndicator("ind_001", { description: "   " });
    const updated = useStore.getState().indicators.find((i) => i.id === "ind_001");
    expect(updated?.description).toBeUndefined();
  });
});
