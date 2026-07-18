"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { FileText, Image as ImageIcon, X } from "lucide-react";
import {
  MAX_ATTACHMENTS,
  classifyAttachmentKind,
  validateAttachmentFile,
  type AgentAttachment,
  type AgentAttachmentMeta,
} from "@/lib/agent/attachments";

/** Downscale so a screenshot stays well under the server-action body limit. */
const IMAGE_MAX_EDGE = 1568;
const IMAGE_QUALITY = 0.85;

function randomId(): string {
  return `att_${Math.random().toString(36).slice(2, 10)}`;
}

async function downscaleImageToDataUrl(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, IMAGE_MAX_EDGE / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Image canvas unavailable");
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close?.();
  return canvas.toDataURL("image/jpeg", IMAGE_QUALITY);
}

async function readAttachmentFile(file: File): Promise<AgentAttachment> {
  const validation = validateAttachmentFile(file);
  if (!validation.ok) throw new Error(validation.error);
  const kind = classifyAttachmentKind(file.type, file.name)!;
  if (kind === "image") {
    const dataUrl = await downscaleImageToDataUrl(file);
    return {
      id: randomId(),
      name: file.name,
      mimeType: "image/jpeg",
      size: file.size,
      kind,
      dataUrl,
    };
  }
  const text = await file.text();
  return {
    id: randomId(),
    name: file.name,
    mimeType: file.type || "text/plain",
    size: file.size,
    kind,
    text,
  };
}

export function useAttachmentPicker() {
  const [attachments, setAttachments] = useState<AgentAttachment[]>([]);
  const [error, setError] = useState<string | null>(null);
  const countRef = useRef(0);

  useEffect(() => {
    countRef.current = attachments.length;
  }, [attachments]);

  const addFiles = useCallback(async (files: FileList | File[]) => {
    setError(null);
    const incoming = Array.from(files);
    const added: AgentAttachment[] = [];
    let count = countRef.current;
    for (const file of incoming) {
      if (count >= MAX_ATTACHMENTS) {
        setError(`You can attach up to ${MAX_ATTACHMENTS} files.`);
        break;
      }
      try {
        added.push(await readAttachmentFile(file));
        count += 1;
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not read that file.");
      }
    }
    if (added.length > 0) {
      setAttachments((prev) => [...prev, ...added].slice(0, MAX_ATTACHMENTS));
    }
  }, []);

  const remove = useCallback((id: string) => {
    setAttachments((prev) => prev.filter((a) => a.id !== id));
  }, []);

  const clear = useCallback(() => setAttachments([]), []);

  return { attachments, error, addFiles, remove, clear };
}

function AttachmentChip({
  attachment,
  onRemove,
}: {
  attachment: Pick<AgentAttachmentMeta, "id" | "name" | "kind">;
  onRemove?: (id: string) => void;
}) {
  const Icon = attachment.kind === "image" ? ImageIcon : FileText;
  return (
    <span className="inline-flex max-w-[200px] items-center gap-1.5 rounded-md border border-foreground/10 bg-foreground/[0.04] dark:bg-black/20 px-2 py-1 text-[11px] text-foreground/85">
      <Icon className="h-3 w-3 shrink-0 text-foreground/55" />
      <span className="truncate">{attachment.name}</span>
      {onRemove && (
        <button
          type="button"
          onClick={() => onRemove(attachment.id)}
          aria-label={`Remove ${attachment.name}`}
          className="shrink-0 rounded text-foreground/50 transition-colors hover:text-foreground"
        >
          <X className="h-3 w-3" />
        </button>
      )}
    </span>
  );
}

/** Editable chips in the composer. */
export function AgentAttachmentChips({
  attachments,
  onRemove,
}: {
  attachments: AgentAttachment[];
  onRemove: (id: string) => void;
}) {
  if (attachments.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {attachments.map((a) => (
        <AttachmentChip key={a.id} attachment={a} onRemove={onRemove} />
      ))}
    </div>
  );
}

/** Read-only chips shown on a sent message in the transcript. */
export function AgentMessageAttachments({
  attachments,
}: {
  attachments: AgentAttachmentMeta[];
}) {
  if (attachments.length === 0) return null;
  return (
    <div className="mb-1.5 flex flex-wrap gap-1.5">
      {attachments.map((a) =>
        a.kind === "image" && a.previewUrl ? (
          <a
            key={a.id}
            href={a.previewUrl}
            target="_blank"
            rel="noopener noreferrer"
            title={a.name}
            className="block overflow-hidden rounded-md border border-foreground/10"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={a.previewUrl}
              alt={a.name}
              loading="lazy"
              className="max-h-40 max-w-[200px] object-cover"
            />
          </a>
        ) : (
          <AttachmentChip key={a.id} attachment={a} />
        )
      )}
    </div>
  );
}
