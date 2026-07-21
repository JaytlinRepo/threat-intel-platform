"use client";

import { useEffect, useState } from "react";
import { Check, FolderPlus, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  addToAnalystDirectory,
  ensureAnalystDirectoryHydrated,
} from "@/lib/analyst-directory-store";
import type { AnalystEntityKind } from "@/lib/analyst-workspace";
import { ANALYST_ENTITY_KIND_LABEL } from "@/lib/analyst-workspace";
import { useStore } from "@/lib/store";
import { cn } from "@/lib/utils";

export function AddToAnalystButton({
  entityKind,
  entityId,
  label,
  variant = "outline",
  size = "sm",
  className,
  compact,
}: {
  entityKind: AnalystEntityKind;
  entityId: string;
  label: string;
  variant?: "outline" | "ghost" | "secondary";
  size?: "sm" | "default";
  className?: string;
  /** Icon-only-ish short label for tight chrome (overlay header). */
  compact?: boolean;
}) {
  const tenantId = useStore((s) => s.currentTenantId);
  const userId = useStore((s) => s.currentUserId);
  const [status, setStatus] = useState<"idle" | "saving" | "added" | "exists">("idle");

  useEffect(() => {
    if (tenantId && userId) ensureAnalystDirectoryHydrated(tenantId, userId);
  }, [tenantId, userId]);

  useEffect(() => {
    if (status !== "added" && status !== "exists") return;
    const timer = window.setTimeout(() => setStatus("idle"), 1800);
    return () => window.clearTimeout(timer);
  }, [status]);

  function onAdd() {
    if (!tenantId || !userId || status === "saving") return;
    setStatus("saving");
    const result = addToAnalystDirectory(tenantId, userId, {
      entityKind,
      entityId,
      label,
    });
    setStatus(result.created ? "added" : "exists");
  }

  const kindLabel = ANALYST_ENTITY_KIND_LABEL[entityKind];
  const text =
    status === "saving"
      ? "Saving…"
      : status === "added"
        ? "Added"
        : status === "exists"
          ? "In IRE"
          : compact
            ? "IRE"
            : `Add to IRE`;

  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      className={cn("gap-1.5", className)}
      onClick={onAdd}
      disabled={status === "saving"}
      title={`Save this ${kindLabel.toLowerCase()} to your IRE Inbox`}
    >
      {status === "saving" ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
      ) : status === "added" || status === "exists" ? (
        <Check className="h-3.5 w-3.5" />
      ) : (
        <FolderPlus className="h-3.5 w-3.5" />
      )}
      {text}
    </Button>
  );
}
