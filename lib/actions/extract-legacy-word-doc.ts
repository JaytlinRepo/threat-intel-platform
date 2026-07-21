"use server";

/**
 * Extract plain text from a legacy Word .doc (OLE) upload.
 * Kept server-side — word-extractor needs Node Buffer APIs.
 */

import WordExtractor from "word-extractor";

const MAX_BYTES = 12 * 1024 * 1024;

export async function extractLegacyWordDocText(
  formData: FormData
): Promise<{ text: string } | { error: string }> {
  const file = formData.get("file");
  if (!(file instanceof File)) {
    return { error: "No Word document uploaded." };
  }

  const name = file.name.toLowerCase();
  if (name.endsWith(".docx")) {
    return { error: "Use .docx client extraction for Open XML documents." };
  }
  if (file.size > MAX_BYTES) {
    return { error: "Word document is too large to scan (max 12 MB)." };
  }

  try {
    const extractor = new WordExtractor();
    const buffer = Buffer.from(await file.arrayBuffer());
    const extracted = await extractor.extract(buffer);
    const body = extracted.getBody()?.trim() ?? "";
    const headers = extracted.getHeaders()?.trim() ?? "";
    const footers = extracted.getFooters()?.trim() ?? "";
    const text = [headers, body, footers].filter(Boolean).join("\n\n");
    if (!text.trim()) {
      return {
        error:
          "No extractable text found in this .doc. Try saving as .docx or PDF, or paste indicators manually.",
      };
    }
    return { text };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return {
      error: `Could not read this .doc (${message}). Save as .docx or PDF and upload again.`,
    };
  }
}
