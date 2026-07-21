"use client";

import { useEffect, useState } from "react";
import { Download, FileText } from "lucide-react";
import { useStore } from "@/lib/store";
import {
  downloadSourceDocumentBlob,
  getSourceDocumentBlob,
  isIndexedDbStorageRef,
} from "@/lib/source-document-blob-store";
import { relativeTime } from "@/lib/utils";

/** Compact provenance line — enough to find / re-download the upload later. */
export function IndicatorSourceDocumentCard({
  sourceDocumentId,
}: {
  sourceDocumentId: string;
}) {
  const document = useStore((s) =>
    s.sourceDocuments.find((doc) => doc.id === sourceDocumentId)
  );
  const [canDownload, setCanDownload] = useState(false);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setCanDownload(false);
    if (!document?.storageRef || !isIndexedDbStorageRef(document.storageRef)) {
      return;
    }
    void getSourceDocumentBlob(document.storageRef)
      .then((record) => {
        if (!cancelled) setCanDownload(Boolean(record));
      })
      .catch(() => {
        if (!cancelled) setCanDownload(false);
      });
    return () => {
      cancelled = true;
    };
  }, [document?.storageRef]);

  if (!document) {
    return (
      <p className="text-[12px] text-foreground/65">
        Source report · record unavailable in this session
      </p>
    );
  }

  async function onDownload() {
    if (!document?.storageRef || downloading) return;
    setDownloading(true);
    try {
      const ok = await downloadSourceDocumentBlob(document.storageRef);
      if (!ok) setCanDownload(false);
    } finally {
      setDownloading(false);
    }
  }

  return (
    <p
      className="inline-flex max-w-full flex-wrap items-center gap-x-1.5 gap-y-1 text-[12px] text-foreground/70"
      title={`Fingerprint ${document.contentFingerprint} · ${document.id}`}
    >
      <FileText className="h-3 w-3 shrink-0 text-foreground/55" aria-hidden />
      <span className="shrink-0">Source report</span>
      <span className="text-foreground/55">·</span>
      <span className="min-w-0 truncate font-mono text-foreground/85">{document.filename}</span>
      <span className="text-foreground/55">·</span>
      <span className="shrink-0">{relativeTime(document.uploadedAt)}</span>
      {canDownload && (
        <>
          <span className="text-foreground/55">·</span>
          <button
            type="button"
            onClick={() => void onDownload()}
            disabled={downloading}
            className="inline-flex items-center gap-1 text-foreground/80 underline-offset-2 hover:text-foreground hover:underline disabled:opacity-60"
          >
            <Download className="h-3 w-3" aria-hidden />
            {downloading ? "Preparing…" : "Download"}
          </button>
        </>
      )}
    </p>
  );
}
