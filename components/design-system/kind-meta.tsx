/**
 * Kind / type metadata — muted uppercase labels only.
 * Never pastel pills, never severity colors.
 */

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Shared class for CVE / Malware / indicator-type meta in lists and rails. */
export const KIND_META_CLASS =
  "text-[10px] font-medium uppercase tracking-[0.14em] text-foreground/45";

export function KindMeta({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return <span className={cn(KIND_META_CLASS, className)}>{children}</span>;
}
