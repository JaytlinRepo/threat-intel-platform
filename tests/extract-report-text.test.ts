import { describe, expect, it } from "vitest";
import {
  classifyReportFile,
  INDICATOR_REPORT_ACCEPT,
} from "@/lib/extract-report-text";
import { parseIndicatorReport } from "@/lib/parse-indicator-report";

describe("classifyReportFile", () => {
  it("recognizes PDF and Word reports", () => {
    expect(classifyReportFile({ name: "bulletin.pdf", type: "application/pdf" })).toBe("pdf");
    expect(
      classifyReportFile({
        name: "share.docx",
        type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      })
    ).toBe("docx");
    expect(classifyReportFile({ name: "legacy.doc", type: "application/msword" })).toBe("doc");
  });

  it("recognizes text-like reports", () => {
    expect(classifyReportFile({ name: "iocs.csv", type: "text/csv" })).toBe("text");
    expect(classifyReportFile({ name: "notes.md" })).toBe("text");
  });

  it("rejects unknown binaries", () => {
    expect(classifyReportFile({ name: "payload.exe", type: "application/octet-stream" })).toBe(
      null
    );
  });
});

describe("INDICATOR_REPORT_ACCEPT", () => {
  it("includes pdf and word extensions", () => {
    expect(INDICATOR_REPORT_ACCEPT).toContain(".pdf");
    expect(INDICATOR_REPORT_ACCEPT).toContain(".doc");
    expect(INDICATOR_REPORT_ACCEPT).toContain(".docx");
  });
});

describe("parseIndicatorReport after document text extraction", () => {
  it("scans prose extracted from a PDF/Word-style report for IOCs", () => {
    const extractedFromPdf = [
      "Confidential ISAC bulletin — Week 29",
      "Observed C2 at 198.51.100.77 communicating with drop.example.net.",
      "Phishing URL: https://login-example.net/session",
      "Payload SHA-256: " + "a".repeat(64),
    ].join("\n");

    const rows = parseIndicatorReport(extractedFromPdf);
    const values = rows.map((row) => row.value);
    expect(values).toContain("198.51.100.77");
    expect(values).toContain("drop.example.net");
    expect(values).toContain("https://login-example.net/session");
    expect(values.some((value) => value.length === 64)).toBe(true);
  });
});
