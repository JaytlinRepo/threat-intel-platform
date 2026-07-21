import { describe, expect, it } from "vitest";
import {
  matchTenantEnvironmentIndicator,
  buildTenantEnvironmentReply,
  type EnvironmentIndicator,
  type EnvironmentThreatGroup,
} from "@/lib/agent/lookup-environment";
import { makeEvidence, makeSource } from "./fixtures";

const APT29: EnvironmentThreatGroup = {
  id: "tg_apt29",
  canonicalName: "APT29",
  aliases: ["Cozy Bear"],
};

const c2Ip: EnvironmentIndicator = {
  id: "ind_007",
  type: "ip",
  value: "185.220.101.42",
  state: "published",
  activityClass: "c2",
  internalObservation: true,
  internalBypassed: true,
  threatGroupIds: ["tg_apt29"],
  tags: ["apt29", "c2"],
};

const env = { indicators: [c2Ip], threatGroups: [APT29] };

describe("matchTenantEnvironmentIndicator", () => {
  it("recognizes an IOC that's in the tenant inventory", () => {
    expect(
      matchTenantEnvironmentIndicator("what can you tell me about 185.220.101.42?", env)?.id
    ).toBe("ind_007");
  });

  it("returns null for an IOC not in the tenant", () => {
    expect(matchTenantEnvironmentIndicator("look up 8.8.8.8", env)).toBeNull();
  });

  it("returns null when no IOC is mentioned or env is empty", () => {
    expect(matchTenantEnvironmentIndicator("how do I make a collection?", env)).toBeNull();
    expect(matchTenantEnvironmentIndicator("about 185.220.101.42", null)).toBeNull();
    expect(
      matchTenantEnvironmentIndicator("about 185.220.101.42", { indicators: [] })
    ).toBeNull();
  });
});

describe("buildTenantEnvironmentReply", () => {
  it("leads with in-environment framing, internal sighting, and attribution", () => {
    const reply = buildTenantEnvironmentReply(c2Ip, [APT29]);
    expect(reply).toMatch(/is in your environment/);
    expect(reply).toMatch(/observed in your own telemetry/);
    expect(reply).toMatch(/APT29/);
    expect(reply).toMatch(/bypassed a control/);
    expect(reply).toMatch(/Open the indicator/);
  });

  it("notes the absence of an internal sighting when not observed", () => {
    const noSighting: EnvironmentIndicator = {
      ...c2Ip,
      internalObservation: false,
      internalBypassed: false,
    };
    const reply = buildTenantEnvironmentReply(noSighting, [APT29]);
    expect(reply).toMatch(/No internal sighting yet/);
    expect(reply).not.toMatch(/observed in your own telemetry/);
  });

  it("omits attribution cleanly when no threat group is linked", () => {
    const unattributed: EnvironmentIndicator = { ...c2Ip, threatGroupIds: [] };
    const reply = buildTenantEnvironmentReply(unattributed, []);
    expect(reply).not.toMatch(/attributed to/);
    expect(reply).toMatch(/is in your environment/);
  });

  it("includes enterprise score and disposition when tenant context is provided", () => {
    const siem = makeSource({ id: "src_siem", category: "internal", reliability: 0.9 });
    const evidence = [
      makeEvidence({
        id: "ev_siem",
        subjectId: c2Ip.id,
        sourceId: siem.id,
        claimType: "network_telemetry",
        signal: "supporting",
        claimValue: "Beaconing observed on corp network",
      }),
    ];
    const dispositions = [
      {
        id: "disp_1",
        indicatorId: c2Ip.id,
        controlId: "ctrl_ngfw",
        controlKind: "ngfw" as const,
        outcome: "bypassed" as const,
        bypassCause: "coverage_gap" as const,
        analystConfirmed: true,
        encounterCount: 3,
        blockCount: 0,
        deployedAt: "2026-05-01T00:00:00.000Z",
        lastEncounterAt: "2026-05-10T00:00:00.000Z",
      },
    ];
    const reply = buildTenantEnvironmentReply(c2Ip, [APT29], {
      evidence,
      sources: { [siem.id]: siem },
      dispositions,
    });
    expect(reply).toMatch(/Computed score/);
    expect(reply).toMatch(/includes tenant environment signal/);
    expect(reply).toMatch(/Latest disposition/);
    expect(reply).toMatch(/coverage gap/);
  });
});
