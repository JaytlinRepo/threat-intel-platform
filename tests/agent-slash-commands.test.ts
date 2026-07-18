import { describe, expect, it } from "vitest";
import {
  expandSlashDraft,
  matchSlashCommands,
  parseSlashDraft,
  resolveSlashCommand,
} from "@/lib/agent/slash-commands";

describe("parseSlashDraft", () => {
  it("splits trigger and args and lowercases the trigger", () => {
    expect(parseSlashDraft("/CVE CVE-2024-1234")).toEqual({
      trigger: "/cve",
      args: "CVE-2024-1234",
    });
    expect(parseSlashDraft("/associations")).toEqual({ trigger: "/associations", args: "" });
  });

  it("returns null for non-slash drafts", () => {
    expect(parseSlashDraft("what is this")).toBeNull();
  });
});

describe("matchSlashCommands", () => {
  it("suggests commands by trigger prefix while typing", () => {
    expect(matchSlashCommands("/c").map((c) => c.name).sort()).toEqual(["compare", "cve"]);
    expect(matchSlashCommands("/ass").map((c) => c.name)).toEqual(["associations"]);
  });

  it("keeps the command matched once args are being typed", () => {
    expect(matchSlashCommands("/cve CVE-2024-1").map((c) => c.name)).toEqual(["cve"]);
  });

  it("returns nothing for non-slash input", () => {
    expect(matchSlashCommands("hello")).toEqual([]);
  });
});

describe("resolveSlashCommand", () => {
  it("resolves an exact trigger with its args", () => {
    const resolved = resolveSlashCommand("/compare 1.1.1.1 8.8.8.8");
    expect(resolved?.command.name).toBe("compare");
    expect(resolved?.args).toBe("1.1.1.1 8.8.8.8");
  });

  it("does not resolve a partial trigger", () => {
    expect(resolveSlashCommand("/comp 1.1.1.1")).toBeNull();
  });
});

describe("expandSlashDraft", () => {
  it("associations uses explicit arg, else the active indicator, else generic", () => {
    expect(expandSlashDraft("/associations 203.91.75.89")).toContain("203.91.75.89");
    expect(expandSlashDraft("/associations", "1.1.1.1")).toContain("1.1.1.1");
    expect(expandSlashDraft("/associations")).toContain("this indicator");
  });

  it("cve requires an id", () => {
    expect(expandSlashDraft("/cve")).toBeNull();
    expect(expandSlashDraft("/cve CVE-2024-1234")).toContain("CVE-2024-1234");
  });

  it("compare requires two operands", () => {
    expect(expandSlashDraft("/compare 1.1.1.1")).toBeNull();
    const both = expandSlashDraft("/compare 1.1.1.1 8.8.8.8");
    expect(both).toContain("1.1.1.1");
    expect(both).toContain("8.8.8.8");
  });

  it("returns null for unknown commands", () => {
    expect(expandSlashDraft("/unknown foo")).toBeNull();
  });
});
