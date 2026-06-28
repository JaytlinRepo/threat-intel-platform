import { describe, expect, it } from "vitest";
import {
  inferIndicatorType,
  parseBulkInput,
  validateBulkRows,
  type BulkSharedContext,
} from "@/lib/bulk-submit";

const SHARED: BulkSharedContext = {
  sourceOfObservation: "partner_share",
  activityTags: ["Unknown"],
  contextOfObservation:
    "Partner ISAC share from weekly ransomware infrastructure bulletin — observed across three members.",
  sensitivity: "TLP:AMBER",
  corroboratingEvidence: "",
};

describe("inferIndicatorType", () => {
  it("detects common IOC shapes", () => {
    expect(inferIndicatorType("203.0.113.1")).toBe("ip");
    expect(inferIndicatorType("evil.example.com")).toBe("domain");
    expect(inferIndicatorType("https://evil.example/x")).toBe("url");
    expect(inferIndicatorType("a".repeat(64))).toBe("hash_sha256");
    expect(inferIndicatorType("a".repeat(32))).toBe("hash_md5");
  });

  it("refangs defanged values before type inference", () => {
    expect(inferIndicatorType("1.1.1[.]1")).toBe("ip");
    expect(inferIndicatorType("evil[.]example[.]com")).toBe("domain");
  });
});

describe("parseBulkInput", () => {
  it("parses one value per line", () => {
    const rows = parseBulkInput("203.0.113.1\nevil.example.com\n");
    expect(rows).toHaveLength(2);
    expect(rows[0].indicatorType).toBe("ip");
    expect(rows[1].indicatorType).toBe("domain");
  });

  it("parses type,value CSV", () => {
    const rows = parseBulkInput("ip, 203.0.113.9\ndomain,malicious.example.net");
    expect(rows[0].value).toBe("203.0.113.9");
    expect(rows[0].parseError).toBeUndefined();
    expect(rows[1].indicatorType).toBe("domain");
  });

  it("skips blank lines and comments", () => {
    const rows = parseBulkInput("# header\n\n203.0.113.2\n");
    expect(rows).toHaveLength(1);
  });
});

describe("validateBulkRows", () => {
  it("blocks rows that fail schema when context is missing", () => {
    const rows = parseBulkInput("203.0.113.3");
    const validated = validateBulkRows(rows, {
      ...SHARED,
      contextOfObservation: "",
    });
    expect(validated[0].canSubmit).toBe(false);
  });

  it("marks valid rows ready when shared context is complete", () => {
    const rows = parseBulkInput("203.0.113.4\nnot-a-valid-ioc");
    const validated = validateBulkRows(rows, SHARED);
    expect(validated[0].canSubmit).toBe(true);
    expect(validated[1].canSubmit).toBe(false);
  });

  it("applies layer-2 content quality checks to each row", () => {
    const rows = parseBulkInput("203.0.113.5");
    const validated = validateBulkRows(rows, {
      ...SHARED,
      contextOfObservation: "TBD",
    });
    expect(validated[0].findings.some((f) => f.code === "context_placeholder")).toBe(true);
    expect(validated[0].canSubmit).toBe(true);
  });
});
