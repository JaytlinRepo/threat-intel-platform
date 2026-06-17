import { describe, expect, it, beforeEach } from "vitest";
import { useStore } from "@/lib/store";
import { createDemoTenantData } from "@/lib/tenant-bootstrap";

const snapshot = {
  intelligenceRequirements: useStore.getState().intelligenceRequirements,
  audit: useStore.getState().audit,
};

beforeEach(() => {
  useStore.setState({
    intelligenceRequirements: snapshot.intelligenceRequirements.map((ir) => ({ ...ir })),
    audit: snapshot.audit.map((a) => ({ ...a })),
  });
});

describe("addIntelligenceRequirement", () => {
  it("creates a new requirement at the front of the list", () => {
    const before = useStore.getState().intelligenceRequirements.length;
    const ir = useStore.getState().addIntelligenceRequirement({
      pir: "PIR-5: Test requirement",
      description: "Monitoring credential markets.",
      priority: "p1",
      owner: "u_morgan",
      active: true,
    });
    expect(useStore.getState().intelligenceRequirements.length).toBe(before + 1);
    expect(useStore.getState().intelligenceRequirements[0].id).toBe(ir.id);
    expect(ir.pir).toBe("PIR-5: Test requirement");
  });

  it("emits ir.created audit entry", () => {
    const ir = useStore.getState().addIntelligenceRequirement({
      pir: "PIR-6: Audit test",
      description: "Audit trail check.",
      priority: "p2",
      owner: "u_kira",
    });
    expect(useStore.getState().audit[0].action).toBe("ir.created");
    expect(useStore.getState().audit[0].resourceId).toBe(ir.id);
  });
});

describe("updateIntelligenceRequirement", () => {
  it("updates metadata fields", () => {
    useStore.getState().updateIntelligenceRequirement(
      "ir_apt_targeting_us",
      {
        pir: "PIR-1: Updated title",
        description: "Updated description",
        priority: "p2",
        active: false,
      },
      "Quarterly reprioritization"
    );
    const ir = useStore
      .getState()
      .intelligenceRequirements.find((x) => x.id === "ir_apt_targeting_us");
    expect(ir?.pir).toBe("PIR-1: Updated title");
    expect(ir?.description).toBe("Updated description");
    expect(ir?.priority).toBe("p2");
    expect(ir?.active).toBe(false);
    expect(useStore.getState().audit[0].action).toBe("ir.updated");
    expect(useStore.getState().audit[0].justification).toBe("Quarterly reprioritization");
  });

  it("does nothing for unknown id", () => {
    const before = useStore.getState().intelligenceRequirements;
    useStore.getState().updateIntelligenceRequirement("ir_missing", { pir: "Nope" });
    expect(useStore.getState().intelligenceRequirements).toEqual(before);
  });
});

describe("empty tenant requirements", () => {
  it("starts with no requirements until user or demo adds them", () => {
    useStore.getState().resetToEmptyTenant();
    expect(useStore.getState().intelligenceRequirements).toHaveLength(0);
    useStore.setState(createDemoTenantData());
  });
});
