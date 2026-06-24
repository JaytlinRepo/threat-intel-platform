import { describe, expect, it } from "vitest";
import {
  associationPlatformLinks,
  nonAssociationPlatformLinks,
} from "@/lib/indicator-association-links";
import type { ContextLink } from "@/lib/indicator-open-context";

const links: ContextLink[] = [
  { kind: "threat_group", id: "tg_1", label: "APT29" },
  { kind: "cluster", id: "cluster_1", label: "Group #416416", detail: "Shared TLS" },
  { kind: "case", id: "case_1", label: "Finance C2", detail: "open" },
  { kind: "ir", id: "ir_1", label: "PIR-1", detail: "Nation-state" },
];

describe("indicator association links", () => {
  it("splits association links from workflow links", () => {
    expect(associationPlatformLinks(links).map((l) => l.kind)).toEqual([
      "threat_group",
      "cluster",
    ]);
    expect(nonAssociationPlatformLinks(links).map((l) => l.kind)).toEqual(["case", "ir"]);
  });
});
