/**
 * Agent file/image attachments — client-safe types, validation, and IOC
 * extraction. Uploaded artifacts are UNTRUSTED (a phishing screenshot or .eml
 * is adversary-authored); callers must frame extracted content as data, never
 * instructions. See lib/agent/attachment-actions.ts for the model-side envelope.
 */

import type { IndicatorType } from "@/lib/types";
import { inferIndicatorType } from "@/lib/bulk-submit";
import { normalizeIndicatorValue } from "@/lib/indicator-normalize";

export const MAX_ATTACHMENTS = 4;
/** Per-image cap — inlined as base64, so keep it modest. */
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
/** Per-text-file cap — content is inlined into the prompt. */
export const MAX_TEXT_BYTES = 512 * 1024;
export const MAX_EXTRACTED_IOCS = 200;

export const IMAGE_MIME_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
] as const;

/** Text-ish files we can read directly (no binary parsing). */
const TEXT_MIME_TYPES = new Set([
  "text/plain",
  "text/csv",
  "text/tab-separated-values",
  "text/markdown",
  "application/json",
  "application/xml",
  "text/xml",
  "message/rfc822",
]);

const TEXT_EXTENSIONS = new Set([
  "txt",
  "text",
  "log",
  "csv",
  "tsv",
  "json",
  "md",
  "markdown",
  "eml",
  "ioc",
  "iocs",
  "yara",
  "yar",
  "conf",
  "cfg",
  "xml",
]);

export type AgentAttachmentKind = "image" | "text";

export interface AgentAttachment {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  kind: AgentAttachmentKind;
  /** Text kind: raw file text (already truncated to MAX_TEXT_BYTES). */
  text?: string;
  /** Image kind: `data:<mime>;base64,...` for inline vision. */
  dataUrl?: string;
}

/** Transcript descriptor for rendering a sent message. Text payload is dropped;
 *  images keep the downscaled preview so the bubble shows a thumbnail. */
export interface AgentAttachmentMeta {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  kind: AgentAttachmentKind;
  /** Image kind only: `data:image/jpeg;base64,…` downscaled preview for the thumbnail. */
  previewUrl?: string;
}

export interface ExtractedIoc {
  type: IndicatorType;
  value: string;
}

function fileExtension(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot >= 0 ? name.slice(dot + 1).toLowerCase() : "";
}

/** Which handling a file gets, or null if unsupported. */
export function classifyAttachmentKind(
  mimeType: string,
  name: string
): AgentAttachmentKind | null {
  const mime = mimeType.toLowerCase();
  if ((IMAGE_MIME_TYPES as readonly string[]).includes(mime)) return "image";
  if (mime.startsWith("text/")) return "text";
  if (TEXT_MIME_TYPES.has(mime)) return "text";
  // Some browsers report empty/octet-stream for .log/.ioc — fall back to ext.
  if (TEXT_EXTENSIONS.has(fileExtension(name))) return "text";
  return null;
}

export interface AttachmentValidation {
  ok: boolean;
  error?: string;
}

export function validateAttachmentFile(file: {
  name: string;
  type: string;
  size: number;
}): AttachmentValidation {
  const kind = classifyAttachmentKind(file.type, file.name);
  if (!kind) {
    return { ok: false, error: `${file.name}: unsupported file type` };
  }
  const limit = kind === "image" ? MAX_IMAGE_BYTES : MAX_TEXT_BYTES;
  if (file.size > limit) {
    const mb = (limit / (1024 * 1024)).toFixed(mbHasFraction(limit) ? 1 : 0);
    return {
      ok: false,
      error: `${file.name}: too large (max ${
        kind === "image" ? `${mb} MB` : `${Math.round(limit / 1024)} KB`
      })`,
    };
  }
  return { ok: true };
}

function mbHasFraction(bytes: number): boolean {
  return (bytes / (1024 * 1024)) % 1 !== 0;
}

export function attachmentToMeta(attachment: AgentAttachment): AgentAttachmentMeta {
  return {
    id: attachment.id,
    name: attachment.name,
    mimeType: attachment.mimeType,
    size: attachment.size,
    kind: attachment.kind,
    // Keep the already-downscaled image for the transcript thumbnail; text
    // payloads are never carried into the transcript.
    previewUrl: attachment.kind === "image" ? attachment.dataUrl : undefined,
  };
}

// --- IOC extraction -------------------------------------------------------

/** Undo common defanging so bracketed/hxxp IOCs still match. */
function refangText(text: string): string {
  return text
    .replace(/h(?:xx|tt)ps?/gi, (m) => (/s$/i.test(m) ? "https" : "http"))
    .replace(/\[\.\]|\(\.\)|\[dot\]|\{dot\}|\(dot\)/gi, ".")
    .replace(/\[:\]/g, ":")
    .replace(/\[@\]|\(at\)|\[at\]/gi, "@");
}

const URL_RE = /\bhttps?:\/\/[^\s"'<>()\[\]{}]+/gi;
const EMAIL_RE = /\b[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}\b/gi;
const IPV4_RE = /\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b/g;
const HASH_RE = /\b[a-fA-F0-9]{64}\b|\b[a-fA-F0-9]{32}\b/g;
const DOMAIN_RE = /\b(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}\b/gi;

/** TLDs that are almost always file extensions or code, not real domains. */
const NON_DOMAIN_TLDS = new Set([
  "txt","log","csv","json","md","html","htm","js","ts","css","png","jpg","jpeg",
  "gif","webp","svg","pdf","doc","docx","xls","xlsx","exe","dll","zip","tar","gz",
  "php","py","rb","sh","yml","yaml","xml","ini","conf","cfg","bak","tmp","dat",
]);

function addIoc(
  out: Map<string, ExtractedIoc>,
  type: IndicatorType,
  rawValue: string
): void {
  const normalized = normalizeIndicatorValue(type, rawValue);
  if (!normalized) return;
  out.set(`${type}:${normalized}`, { type, value: normalized });
}

/**
 * Pull IOCs (URL, email, IP, hash, domain) out of free text. Defanged forms
 * are refanged first; results are typed, normalized, and deduped.
 */
export function extractIocsFromText(
  text: string,
  limit = MAX_EXTRACTED_IOCS
): ExtractedIoc[] {
  if (!text) return [];
  const refanged = refangText(text);
  const out = new Map<string, ExtractedIoc>();

  for (const m of refanged.matchAll(URL_RE)) {
    addIoc(out, "url", m[0].replace(/[.,;:)\]}'"]+$/, ""));
  }
  for (const m of refanged.matchAll(EMAIL_RE)) addIoc(out, "email", m[0]);
  for (const m of refanged.matchAll(IPV4_RE)) addIoc(out, "ip", m[0]);
  for (const m of refanged.matchAll(HASH_RE)) {
    const type = inferIndicatorType(m[0]);
    if (type === "hash_md5" || type === "hash_sha256") addIoc(out, type, m[0]);
  }
  for (const m of refanged.matchAll(DOMAIN_RE)) {
    const value = m[0];
    const tld = value.slice(value.lastIndexOf(".") + 1).toLowerCase();
    if (NON_DOMAIN_TLDS.has(tld)) continue;
    addIoc(out, "domain", value);
  }

  return Array.from(out.values()).slice(0, limit);
}

/** Order IOC types the way analysts scan them. */
export function sortExtractedIocs(iocs: ExtractedIoc[]): ExtractedIoc[] {
  const rank: Record<string, number> = {
    ip: 0,
    domain: 1,
    url: 2,
    hash_sha256: 3,
    hash_md5: 4,
    email: 5,
  };
  return [...iocs].sort(
    (a, b) => (rank[a.type] ?? 9) - (rank[b.type] ?? 9) || a.value.localeCompare(b.value)
  );
}
