/**
 * Extract plain text from an uploaded indicator report so IOC scanning can run.
 * Text formats are read directly; PDF/DOCX parse in the browser; legacy .doc
 * goes through a server action (binary OLE).
 */

import { extractLegacyWordDocText } from "@/lib/actions/extract-legacy-word-doc";

export type ReportFileKind = "text" | "pdf" | "docx" | "doc";

const TEXT_EXTENSIONS = new Set([
  "csv",
  "txt",
  "json",
  "md",
  "markdown",
  "log",
  "eml",
  "tsv",
  "ioc",
  "iocs",
]);

/** Max upload size for binary reports (PDF / Word). */
export const MAX_REPORT_FILE_BYTES = 12 * 1024 * 1024;

/** Filename extensions + MIME types for the bulk-upload control. */
export const INDICATOR_REPORT_ACCEPT = [
  ".csv",
  ".txt",
  ".json",
  ".md",
  ".log",
  ".eml",
  ".pdf",
  ".doc",
  ".docx",
  "text/csv",
  "text/plain",
  "application/json",
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
].join(",");

export function classifyReportFile(file: {
  name: string;
  type?: string;
}): ReportFileKind | null {
  const name = file.name.toLowerCase();
  const ext = name.includes(".") ? name.slice(name.lastIndexOf(".") + 1) : "";
  const mime = (file.type ?? "").toLowerCase();

  if (ext === "pdf" || mime === "application/pdf") return "pdf";
  if (
    ext === "docx" ||
    mime === "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  ) {
    return "docx";
  }
  if (ext === "doc" || mime === "application/msword") return "doc";
  if (TEXT_EXTENSIONS.has(ext) || mime.startsWith("text/") || mime === "application/json") {
    return "text";
  }
  return null;
}

export async function extractReportFileText(file: File): Promise<{
  text: string;
  kind: ReportFileKind;
}> {
  if (file.size > MAX_REPORT_FILE_BYTES) {
    throw new Error(
      `Report is too large (${formatBytes(file.size)}). Max is ${formatBytes(MAX_REPORT_FILE_BYTES)}.`
    );
  }

  const kind = classifyReportFile(file);
  if (!kind) {
    throw new Error(
      "Unsupported report type. Use PDF, Word (.doc/.docx), CSV, TXT, JSON, markdown, log, or email."
    );
  }

  if (kind === "text") {
    const text = await file.text();
    return { text, kind };
  }

  if (kind === "pdf") {
    const text = await extractPdfText(file);
    assertExtractedText(text, "PDF");
    return { text, kind };
  }

  if (kind === "docx") {
    const text = await extractDocxText(file);
    assertExtractedText(text, "Word (.docx)");
    return { text, kind };
  }

  const text = await extractDocText(file);
  assertExtractedText(text, "Word (.doc)");
  return { text, kind };
}

function assertExtractedText(text: string, label: string): void {
  if (text.trim().length === 0) {
    throw new Error(
      `No extractable text found in this ${label}. Scanned/image-only files need OCR first, or paste indicators manually.`
    );
  }
}

async function extractPdfText(file: File): Promise<string> {
  const pdfjs = await import("pdfjs-dist");
  // Match worker to the installed package version (CDN) — avoids Next bundling the worker.
  pdfjs.GlobalWorkerOptions.workerSrc = `https://cdn.jsdelivr.net/npm/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;

  const data = new Uint8Array(await file.arrayBuffer());
  const doc = await pdfjs.getDocument({ data }).promise;
  const pages: string[] = [];

  for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber++) {
    const page = await doc.getPage(pageNumber);
    const content = await page.getTextContent();
    const line = content.items
      .map((item) => ("str" in item ? String(item.str) : ""))
      .filter(Boolean)
      .join(" ");
    if (line.trim()) pages.push(line);
  }

  await doc.destroy();
  return pages.join("\n");
}

async function extractDocxText(file: File): Promise<string> {
  const mammoth = await import("mammoth");
  const arrayBuffer = await file.arrayBuffer();
  const result = await mammoth.extractRawText({ arrayBuffer });
  return result.value ?? "";
}

async function extractDocText(file: File): Promise<string> {
  // Legacy OLE .doc — Node-only parser via server action.
  const formData = new FormData();
  formData.set("file", file);
  const result = await extractLegacyWordDocText(formData);
  if ("error" in result) {
    throw new Error(result.error);
  }
  return result.text;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
