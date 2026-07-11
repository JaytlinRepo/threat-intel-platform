"use server";

import {
  analyzeAgentAttachments,
  type AnalyzeAttachmentInput,
  type AnalyzeAttachmentsResult,
} from "@/lib/ai/attachment-analyze";
import {
  IMAGE_MIME_TYPES,
  MAX_ATTACHMENTS,
  MAX_IMAGE_BYTES,
  MAX_TEXT_BYTES,
} from "@/lib/agent/attachments";

const IMAGE_DATA_URL_RE = /^data:(image\/(?:png|jpeg|webp|gif));base64,([a-z0-9+/=]+)$/i;

/** base64 length → decoded byte count. */
function base64Bytes(b64: string): number {
  const padding = b64.endsWith("==") ? 2 : b64.endsWith("=") ? 1 : 0;
  return Math.floor((b64.length * 3) / 4) - padding;
}

/** Drop anything that violates mime/size limits before it reaches the model. */
function sanitizeAttachments(attachments: AnalyzeAttachmentInput[]): AnalyzeAttachmentInput[] {
  const clean: AnalyzeAttachmentInput[] = [];
  for (const a of attachments.slice(0, MAX_ATTACHMENTS)) {
    if (a.kind === "image") {
      const match = a.dataUrl ? IMAGE_DATA_URL_RE.exec(a.dataUrl) : null;
      if (!match) continue;
      if (!(IMAGE_MIME_TYPES as readonly string[]).includes(match[1]!.toLowerCase())) continue;
      if (base64Bytes(match[2]!) > MAX_IMAGE_BYTES) continue;
      clean.push({ name: a.name, kind: "image", mimeType: match[1]!, dataUrl: a.dataUrl });
    } else if (a.kind === "text" && typeof a.text === "string") {
      clean.push({
        name: a.name,
        kind: "text",
        mimeType: a.mimeType || "text/plain",
        text: a.text.slice(0, MAX_TEXT_BYTES),
      });
    }
  }
  return clean;
}

export async function agentAnalyzeAttachmentsAction(input: {
  question: string;
  attachments: AnalyzeAttachmentInput[];
}): Promise<AnalyzeAttachmentsResult> {
  const attachments = sanitizeAttachments(input.attachments ?? []);
  if (attachments.length === 0) {
    return {
      prose: "I couldn't read those attachments — supported types are images (PNG/JPEG/WebP/GIF) and text files (.txt, .csv, .log, .eml, .json, .md).",
      source: "deterministic",
      iocs: [],
    };
  }
  return analyzeAgentAttachments({ question: input.question ?? "", attachments });
}
