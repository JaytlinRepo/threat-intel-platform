// Export utilities — CSV (with BOM) and Excel-compatible HTML. Audit-logged
// at call sites; these tests cover the serialization contract.

import { describe, it, expect } from "vitest";
import {
  dateStampedFilename,
  indicatorColumns,
  toCSV,
  toExcelHTML,
  type ExportColumn,
} from "@/lib/export";
import { makeEvidence, makeIndicator, makeSource, makeThreatGroup } from "./fixtures";

const trivialCols: ExportColumn<{ a: string; b: number }>[] = [
  { key: "a", label: "Letter", value: (r) => r.a },
  { key: "b", label: "Number", value: (r) => r.b },
];

describe("toCSV()", () => {
  it("prepends a UTF-8 BOM so Excel detects encoding", () => {
    const out = toCSV([], trivialCols);
    expect(out.charCodeAt(0)).toBe(0xfeff);
  });

  it("renders headers then one row per record", () => {
    const out = toCSV([{ a: "x", b: 1 }, { a: "y", b: 2 }], trivialCols);
    const lines = out.replace("\ufeff", "").split("\r\n");
    expect(lines[0]).toBe("Letter,Number");
    expect(lines[1]).toBe("x,1");
    expect(lines[2]).toBe("y,2");
  });

  it("escapes quotes by doubling", () => {
    const out = toCSV([{ a: 'has "quotes"', b: 0 }], trivialCols);
    expect(out).toContain('"has ""quotes"""');
  });

  it("escapes cells containing commas", () => {
    const out = toCSV([{ a: "a,b,c", b: 0 }], trivialCols);
    expect(out).toContain('"a,b,c"');
  });

  it("escapes cells containing newlines", () => {
    const out = toCSV([{ a: "line1\nline2", b: 0 }], trivialCols);
    expect(out).toContain('"line1\nline2"');
  });

  it("renders null and undefined as empty cells", () => {
    const cols: ExportColumn<{ x: unknown; y: unknown }>[] = [
      { key: "x", label: "X", value: (r) => r.x as string | null | undefined },
      { key: "y", label: "Y", value: (r) => r.y as string | null | undefined },
    ];
    const out = toCSV([{ x: null, y: "v" }, { x: undefined, y: "w" }], cols);
    const lines = out.replace("\ufeff", "").split("\r\n");
    // Row shape: empty cell + comma + value. Both null and undefined render empty.
    expect(lines[1]).toBe(",v");
    expect(lines[2]).toBe(",w");
  });
});

describe("toExcelHTML()", () => {
  it("produces a valid HTML table with a header row", () => {
    const html = toExcelHTML([{ a: "x", b: 1 }], trivialCols, "Sheet1");
    expect(html).toContain("<table");
    expect(html).toContain("<th");
    expect(html).toContain("Letter");
    expect(html).toContain("Number");
    expect(html).toContain("<td");
  });

  it("embeds the sheet name in mso ExcelWorkbook xml", () => {
    const html = toExcelHTML([], trivialCols, "Custom Sheet Name");
    expect(html).toContain("<x:Name>Custom Sheet Name</x:Name>");
  });

  it("HTML-escapes cell content", () => {
    const html = toExcelHTML([{ a: "<script>", b: 0 }], trivialCols, "x");
    expect(html).toContain("&lt;script&gt;");
    expect(html).not.toContain("<script>");
  });
});

describe("dateStampedFilename()", () => {
  it("includes the stem and extension", () => {
    const f = dateStampedFilename("search-results", "csv");
    expect(f.startsWith("search-results-")).toBe(true);
    expect(f.endsWith(".csv")).toBe(true);
  });

  it("includes an ISO-style date in the middle", () => {
    const f = dateStampedFilename("x", "xls");
    expect(f).toMatch(/x-\d{4}-\d{2}-\d{2}-\d{4}\.xls/);
  });
});

describe("indicatorColumns()", () => {
  it("returns a column set with the expected analyst-portable fields", () => {
    const cols = indicatorColumns([], {}, []);
    const keys = cols.map((c) => c.key);
    expect(keys).toContain("value");
    expect(keys).toContain("type");
    expect(keys).toContain("score");
    expect(keys).toContain("completeness");
    expect(keys).toContain("internal");
    expect(keys).toContain("mass_scanner");
    expect(keys).toContain("threat_groups");
  });

  it("renders threat group canonical names rather than IDs", () => {
    const tg = makeThreatGroup({ id: "tg_apt29", canonicalName: "APT29" });
    const cols = indicatorColumns([], {}, [tg]);
    const ind = makeIndicator({ threatGroupIds: ["tg_apt29"] });
    const tgCol = cols.find((c) => c.key === "threat_groups")!;
    expect(tgCol.value(ind)).toBe("APT29");
  });

  it("computes a verdict score for the score column", () => {
    const ind = makeIndicator();
    const source = makeSource();
    const ev = makeEvidence();
    const cols = indicatorColumns([ev], { src_a: source }, []);
    const scoreCol = cols.find((c) => c.key === "score")!;
    const score = scoreCol.value(ind);
    expect(typeof score).toBe("number");
    expect(score).toBeGreaterThanOrEqual(0);
    expect(score as number).toBeLessThanOrEqual(1000);
  });
});
