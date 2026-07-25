"use client";

import { useMemo, useState } from "react";
import { X, GitBranch } from "lucide-react";
import { buildAssociationAlerts, alertNoveltyLabel } from "@/lib/association-alerts";
import type { AssociationAlert } from "@/lib/association-alerts";
import { useStore, useSourcesMap } from "@/lib/store";
import { useWorkbenchQuery } from "@/components/workbench/workbench-query-context";
import { AssociationLinkPopout } from "@/components/workbench/association-link-popout";

import { BRAND_API_NAMESPACE } from "@/lib/brand";

const DISMISS_KEY = `${BRAND_API_NAMESPACE}.association-alerts.dismissed`;
const LEGACY_DISMISS_KEY = "threatgrid.association-alerts.dismissed";

function readDismissed(): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    let raw = localStorage.getItem(DISMISS_KEY);
    if (!raw) {
      raw = localStorage.getItem(LEGACY_DISMISS_KEY);
      if (raw) {
        localStorage.setItem(DISMISS_KEY, raw);
        localStorage.removeItem(LEGACY_DISMISS_KEY);
      }
    }
    if (!raw) return new Set();
    return new Set(JSON.parse(raw) as string[]);
  } catch {
    return new Set();
  }
}

function persistDismissed(ids: Set<string>) {
  localStorage.setItem(DISMISS_KEY, JSON.stringify([...ids]));
}

export function AssociationAlertsBanner() {
  const { draft } = useWorkbenchQuery();
  const indicators = useStore((s) => s.indicators);
  const evidence = useStore((s) => s.evidence);
  const sources = useSourcesMap();
  const [dismissed, setDismissed] = useState<Set<string>>(() => readDismissed());
  const [openAlert, setOpenAlert] = useState<AssociationAlert | null>(null);

  const alerts = useMemo(() => {
    if (draft.trim()) return [];
    return buildAssociationAlerts(indicators, evidence, sources, { limit: 2 }).filter(
      (a) => !dismissed.has(a.id)
    );
  }, [draft, indicators, evidence, sources, dismissed]);

  if (alerts.length === 0) return null;

  function dismiss(id: string) {
    setDismissed((prev) => {
      const next = new Set(prev);
      next.add(id);
      persistDismissed(next);
      return next;
    });
    if (openAlert?.id === id) setOpenAlert(null);
  }

  return (
    <>
      <div className="space-y-2">
        {alerts.map((alert) => (
          <div
            key={alert.id}
            className="flex items-start gap-3 rounded-xl border border-foreground/[0.08] bg-gradient-to-b from-foreground/[0.03] to-transparent px-4 py-3"
          >
            <GitBranch className="mt-0.5 h-4 w-4 shrink-0 text-foreground/65" />
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-medium text-foreground">{alert.headline}</p>
              <p className="mt-0.5 text-[12px] leading-relaxed text-foreground/70">{alert.bridge}</p>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-foreground/65">
                <span>{alertNoveltyLabel(alert.novelty)}</span>
                <span className="text-foreground/40">·</span>
                <span>{alert.indicatorIds.length} indicators</span>
                <span className="text-foreground/40">·</span>
                <span>Score {Math.round(alert.discoveryScore * 100)}%</span>
                <button
                  type="button"
                  onClick={() => setOpenAlert(alert)}
                  className="font-medium text-foreground underline-offset-2 hover:underline"
                >
                  View link
                </button>
              </div>
            </div>
            <button
              type="button"
              onClick={() => dismiss(alert.id)}
              aria-label="Dismiss alert"
              className="shrink-0 rounded-md p-1 text-foreground/55 hover:bg-foreground/[0.06] hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>

      {openAlert && (
        <AssociationLinkPopout alert={openAlert} onClose={() => setOpenAlert(null)} />
      )}
    </>
  );
}
