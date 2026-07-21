// Connector runner — invokes one adapter for one integration, normalizes the
// result, and emits an IntegrationSyncEvent. The prototype runs this
// synchronously from a UI action ("Run sync now"); production hands the same
// function to Inngest / BullMQ on a schedule.
//
// What the runner does NOT do:
//   - Decide which adapter to call (registry does that — by IntegrationKind)
//   - Talk to the storage layer directly (caller passes in upsert + audit
//     callbacks so the same runner works against Zustand today and Postgres
//     later)
//   - Manage secrets (caller supplies the decrypted `config` already)
//
// This separation is deliberate: when we wire Prisma + Inngest later, only
// the caller changes. The runner contract — adapter in, sync event out —
// stays the same.

import { getAdapter } from "./registry";
import type {
  AdapterContext,
  AdapterError,
  NormalizedClaim,
  NormalizedTenantAsset,
  NormalizedWorkspaceObservation,
  PushCommand,
  PushResult,
} from "./types";
import type { BypassCause, IntegrationKind } from "../types";
import { userFacingError, userFacingSyncError } from "../user-facing-errors";

/** Hard ceiling on one adapter call (pull or push) when the caller doesn't
 *  pass its own signal — a hung vendor connection must not block a sync
 *  or push job indefinitely. */
export const CONNECTOR_DEFAULT_TIMEOUT_MS = 60_000;

export interface RunnerInput {
  /** The Integration row being synced (gives us tenantId, lastPullAt, kind). */
  integrationId: string;
  tenantId: string;
  kind: IntegrationKind;
  /** Decrypted config — caller pulled this from the per-tenant secret store.
   *  The runner never sees raw secrets at rest. */
  config: Record<string, unknown>;
  lastPullAt?: string;
  signal?: AbortSignal;
  workspaceId?: string;
  inventoryIndicators?: Array<{ type: import("../types").IndicatorType; value: string }>;
  bypassCauseMapping?: Record<string, BypassCause>;
}

export interface RunnerOutcome {
  outcome: "success" | "partial" | "failure";
  durationMs: number;
  /** New normalized claims the runner produced. Caller (storage layer)
   *  upserts these into Indicator + Evidence tables, idempotent on
   *  (tenantId, sourceId, externalId). */
  claims: NormalizedClaim[];
  workspaceObservations: NormalizedWorkspaceObservation[];
  tenantAssets: NormalizedTenantAsset[];
  newestObservedAt?: string;
  quotaUsedPct?: number;
  errorMessage?: string;
  /** Categorised when the adapter throws AdapterError, so the UI can show
   *  "auth failed" vs "rate limited" vs "vendor 5xx" distinctly. */
  errorKind?: AdapterError["kind"];
  retryAfterSeconds?: number;
}

/**
 * Run one adapter pull. Returns a structured outcome — never throws. Caller
 * decides what to persist (a failure with claims = partial; a failure with
 * no claims = failure). Caller also handles retry scheduling based on
 * outcome.errorKind + retryAfterSeconds.
 */
export async function runAdapterPull(input: RunnerInput): Promise<RunnerOutcome> {
  const startedAt = Date.now();
  const adapter = getAdapter(input.kind);
  if (!adapter) {
    return {
      outcome: "failure",
      durationMs: 0,
      claims: [],
      workspaceObservations: [],
      tenantAssets: [],
      errorMessage: userFacingSyncError(`No adapter registered for kind "${input.kind}".`),
      errorKind: "permanent",
    };
  }

  const ctx: AdapterContext = {
    tenantId: input.tenantId,
    config: input.config,
    lastPullAt: input.lastPullAt,
    signal: input.signal ?? AbortSignal.timeout(CONNECTOR_DEFAULT_TIMEOUT_MS),
    workspaceId: input.workspaceId,
    inventoryIndicators: input.inventoryIndicators,
    bypassCauseMapping: input.bypassCauseMapping,
  };

  try {
    const result = await adapter.pull(ctx);
    return {
      outcome: "success",
      durationMs: Date.now() - startedAt,
      claims: result.claims,
      workspaceObservations: result.workspaceObservations ?? [],
      tenantAssets: result.tenantAssets ?? [],
      newestObservedAt: result.newestObservedAt,
      quotaUsedPct: result.quotaUsedPct,
    };
  } catch (err) {
    if (isAdapterError(err)) {
      return {
        outcome: "failure",
        durationMs: Date.now() - startedAt,
        claims: [],
        workspaceObservations: [],
        tenantAssets: [],
        errorMessage: userFacingError(err, "connector_sync", {
          vendorName: adapter.descriptor.displayName,
        }),
        errorKind: err.kind,
        retryAfterSeconds: err.retryAfterSeconds,
      };
    }
    // Any other thrown error is unexpected — surface as transient so the
    // scheduler retries with backoff.
    return {
      outcome: "failure",
      durationMs: Date.now() - startedAt,
      claims: [],
      workspaceObservations: [],
      tenantAssets: [],
      errorMessage: userFacingError(err, "connector_sync", {
        vendorName: adapter.descriptor.displayName,
      }),
      errorKind: "transient",
    };
  }
}

function isAdapterError(e: unknown): e is AdapterError {
  return (
    e instanceof Error &&
    e.name === "AdapterError" &&
    "kind" in e &&
    typeof (e as { kind: unknown }).kind === "string"
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Push runner — symmetric to runAdapterPull but for outbound (D&R) adapters.
// Caller invokes one push per indicator decision (the storage layer fans out
// when an indicator is promoted past a severity threshold to every configured
// D&R integration). Result is recorded against the IntegrationSyncEvent so
// the audit trail captures who-pushed-what-where.

export interface PushRunnerInput {
  integrationId: string;
  tenantId: string;
  kind: IntegrationKind;
  config: Record<string, unknown>;
  command: PushCommand;
  signal?: AbortSignal;
}

export interface PushRunnerOutcome {
  outcome: "success" | "partial" | "failure";
  durationMs: number;
  pushResult?: PushResult;
  errorMessage?: string;
  errorKind?: AdapterError["kind"];
  retryAfterSeconds?: number;
}

/**
 * Send one PushCommand to one integration. Returns a structured outcome —
 * never throws. `success` means the adapter completed without an exception
 * (the underlying PushResult could still report `rejected` or `duplicate`).
 * `failure` means the adapter threw (auth / rate limit / transient /
 * permanent) and the scheduler should decide whether to retry.
 */
export async function runAdapterPush(
  input: PushRunnerInput
): Promise<PushRunnerOutcome> {
  const startedAt = Date.now();
  const adapter = getAdapter(input.kind);
  if (!adapter) {
    return {
      outcome: "failure",
      durationMs: 0,
      errorMessage: userFacingSyncError(`No adapter registered for kind "${input.kind}".`),
      errorKind: "permanent",
    };
  }
  if (!adapter.push) {
    return {
      outcome: "failure",
      durationMs: 0,
      errorMessage: userFacingSyncError(
        `Adapter "${input.kind}" does not support push (pull-only adapter).`
      ),
      errorKind: "permanent",
    };
  }

  const ctx: AdapterContext = {
    tenantId: input.tenantId,
    config: input.config,
    signal: input.signal ?? AbortSignal.timeout(CONNECTOR_DEFAULT_TIMEOUT_MS),
  };

  try {
    const pushResult = await adapter.push(ctx, input.command);
    return {
      outcome: "success",
      durationMs: Date.now() - startedAt,
      pushResult,
    };
  } catch (err) {
    if (isAdapterError(err)) {
      return {
        outcome: "failure",
        durationMs: Date.now() - startedAt,
        errorMessage: userFacingError(err, "connector_sync", {
          vendorName: adapter.descriptor.displayName,
        }),
        errorKind: err.kind,
        retryAfterSeconds: err.retryAfterSeconds,
      };
    }
    return {
      outcome: "failure",
      durationMs: Date.now() - startedAt,
      errorMessage: userFacingError(err, "connector_sync", {
        vendorName: adapter.descriptor.displayName,
      }),
      errorKind: "transient",
    };
  }
}
