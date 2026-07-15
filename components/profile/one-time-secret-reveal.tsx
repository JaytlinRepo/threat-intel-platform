"use client";

import { useState } from "react";
import { CheckCircle2, Copy } from "lucide-react";
import { SecretCredentialField } from "@/components/integrations/secret-credential-field";

export function ProfileOneTimeSecretReveal({
  title,
  description,
  secret,
  secretLabel = "Secret",
  onDismiss,
}: {
  title: string;
  description: string;
  secret: string;
  secretLabel?: string;
  onDismiss: () => void;
}) {
  const [copied, setCopied] = useState(false);

  async function copySecret() {
    try {
      await navigator.clipboard.writeText(secret);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard unavailable */
    }
  }

  return (
    <div className="rounded-xl border border-emerald-300/30 bg-emerald-300/5 p-5">
      <div className="flex items-center gap-2 text-[14px] font-medium text-emerald-200">
        <CheckCircle2 className="h-4 w-4" />
        {title}
      </div>
      <p className="mt-2 text-[13px] text-foreground/80">{description}</p>
      <div className="mt-3 flex flex-wrap items-end gap-2">
        <div className="min-w-[min(100%,20rem)] flex-1">
          <SecretCredentialField
            label={secretLabel}
            value={secret}
            onChange={() => {}}
            kind="secret"
            readOnly
          />
        </div>
        <button
          type="button"
          onClick={() => void copySecret()}
          className="inline-flex items-center gap-1.5 rounded-md border border-foreground/15 px-3 py-1.5 text-[13px] text-foreground hover:bg-foreground/[0.04]"
        >
          <Copy className="h-3.5 w-3.5" />
          {copied ? "Copied" : "Copy"}
        </button>
        <button
          type="button"
          onClick={onDismiss}
          className="text-[13px] text-foreground/60 hover:text-foreground"
        >
          Dismiss
        </button>
      </div>
    </div>
  );
}
