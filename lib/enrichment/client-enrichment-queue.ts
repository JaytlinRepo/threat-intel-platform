/**
 * Client-side queue: enrich indicators after bulk/report submit.
 * When an analyst opens an indicator, interactive enrichment pauses this
 * worker so the open path gets vendor bandwidth first.
 */

import { enrichIndicatorAction } from "@/lib/enrichment/actions";
import { applicableEnrichmentKinds } from "@/lib/enrichment/applicable-kinds";
import { shouldSkipAutoEnrichment } from "@/lib/enrichment/enrichment-staleness";
import { canEdit } from "@/lib/rbac";
import { useStore } from "@/lib/store";

const BREATHE_MS = 75;
const PAUSE_POLL_MS = 200;

type QueueItem = { indicatorId: string };

const queue: QueueItem[] = [];
const queuedIds = new Set<string>();

let interactiveFocusId: string | null = null;
let pumpRunning = false;

export function enqueueBulkSubmitEnrichments(indicatorIds: string[]): number {
  let added = 0;
  for (const indicatorId of indicatorIds) {
    if (!indicatorId || queuedIds.has(indicatorId)) continue;
    if (interactiveFocusId === indicatorId) continue;
    queuedIds.add(indicatorId);
    queue.push({ indicatorId });
    added += 1;
  }
  void pumpClientEnrichmentQueue();
  return added;
}

/** Call when the indicator detail surface mounts — pauses background work. */
export function beginInteractiveEnrichmentPriority(indicatorId: string): void {
  if (!indicatorId) return;
  interactiveFocusId = indicatorId;
  // Drop from background queue; open-path enrichment owns this IOC now.
  for (let i = queue.length - 1; i >= 0; i--) {
    if (queue[i].indicatorId === indicatorId) {
      queue.splice(i, 1);
      queuedIds.delete(indicatorId);
    }
  }
}

/** Call when leaving the indicator detail surface. */
export function endInteractiveEnrichmentPriority(indicatorId: string): void {
  if (interactiveFocusId === indicatorId) {
    interactiveFocusId = null;
    void pumpClientEnrichmentQueue();
  }
}

/** Test helpers */
export function clientEnrichmentQueueSizeForTests(): number {
  return queue.length;
}

export function clearClientEnrichmentQueueForTests(): void {
  queue.length = 0;
  queuedIds.clear();
  interactiveFocusId = null;
  pumpRunning = false;
}

export function interactiveEnrichmentFocusForTests(): string | null {
  return interactiveFocusId;
}

async function pumpClientEnrichmentQueue(): Promise<void> {
  if (pumpRunning) return;
  if (typeof window === "undefined") return;
  pumpRunning = true;

  try {
    while (queue.length > 0) {
      if (interactiveFocusId) {
        await sleep(PAUSE_POLL_MS);
        continue;
      }

      const next = queue.shift();
      if (!next) break;
      queuedIds.delete(next.indicatorId);

      if (interactiveFocusId === next.indicatorId) continue;

      try {
        await enrichOneInBackground(next.indicatorId);
      } catch {
        // Best-effort background enrich — open-path can retry.
      }

      await sleep(BREATHE_MS);
    }
  } finally {
    pumpRunning = false;
    if (queue.length > 0 && !interactiveFocusId) {
      void pumpClientEnrichmentQueue();
    }
  }
}

async function enrichOneInBackground(indicatorId: string): Promise<void> {
  if (interactiveFocusId) return;

  const state = useStore.getState();
  const indicator = state.indicators.find((row) => row.id === indicatorId);
  const user = state.users.find((row) => row.id === state.currentUserId);
  if (!indicator || !user || !canEdit(user)) return;
  if (applicableEnrichmentKinds(indicator.type).length === 0) return;

  const sources = Object.fromEntries(state.sources.map((src) => [src.id, src]));
  if (shouldSkipAutoEnrichment(indicator.id, state.evidence, undefined, sources)) {
    return;
  }

  // Re-check: user may have opened this IOC while we prepared.
  if (interactiveFocusId === indicatorId) return;

  const result = await enrichIndicatorAction({
    role: user.role,
    actorId: user.id,
    tenantId: state.currentTenantId,
    canRead: user.canRead,
    canEdit: user.canEdit,
    canSubmitIndicators: user.canSubmitIndicators,
    indicatorId: indicator.id,
    indicatorType: indicator.type,
    indicatorValue: indicator.value,
    mode: "auto",
    lastManualEnrichmentAt: indicator.lastManualEnrichmentAt,
  });

  if (interactiveFocusId === indicatorId) {
    // Interactive path may already be applying; still merge — apply is idempotent.
  }

  state.applyIndicatorEnrichment(indicator.id, result, { manual: false });
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
