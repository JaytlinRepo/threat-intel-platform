import { describe, expect, it } from "vitest";
import { parseIndicatorReport } from "@/lib/parse-indicator-report";

describe("parseIndicatorReport", () => {
  it("parses dense CSV / line lists", () => {
    const rows = parseIndicatorReport("203.0.113.10\nip, 203.0.113.11\nevil.example.net");
    expect(rows.map((r) => r.value)).toEqual([
      "203.0.113.10",
      "203.0.113.11",
      "evil.example.net",
    ]);
    expect(rows.every((r) => !r.parseError && r.indicatorType)).toBe(true);
  });

  it("parses a JSON array of values and objects", () => {
    const rows = parseIndicatorReport(
      JSON.stringify([
        "203.0.113.20",
        { type: "domain", value: "report.example.com" },
        { indicatorType: "url", value: "https://report.example.com/a" },
      ])
    );
    expect(rows).toHaveLength(3);
    expect(rows[0].indicatorType).toBe("ip");
    expect(rows[1].indicatorType).toBe("domain");
    expect(rows[2].indicatorType).toBe("url");
  });

  it("parses STIX 2 indicator patterns from a bundle", () => {
    const rows = parseIndicatorReport(
      JSON.stringify({
        type: "bundle",
        id: "bundle--test",
        objects: [
          {
            type: "indicator",
            pattern: "[ipv4-addr:value = '198.51.100.44']",
          },
          {
            type: "indicator",
            pattern: "[domain-name:value = 'stix.example.org']",
          },
        ],
      })
    );
    expect(rows.map((r) => r.value).sort()).toEqual([
      "198.51.100.44",
      "stix.example.org",
    ]);
  });

  it("extracts IOCs from a prose report", () => {
    const rows = parseIndicatorReport(
      [
        "Weekly ISAC bulletin.",
        "C2 observed at 203.0.113.77 and payload host payload.example.com.",
        "Phish URL https://lure.example.com/login was delivered to finance.",
      ].join("\n")
    );
    const values = rows.map((r) => r.value);
    expect(values).toContain("203.0.113.77");
    expect(values).toContain("payload.example.com");
    expect(values).toContain("https://lure.example.com/login");
  });

  it("dedupes JSON indicators", () => {
    const rows = parseIndicatorReport(
      JSON.stringify(["203.0.113.30", "203.0.113.30", { type: "ip", value: "203.0.113.30" }])
    );
    expect(rows).toHaveLength(1);
  });
});
