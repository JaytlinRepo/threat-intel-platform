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
import type { AdapterContext, AdapterError, NormalizedClaim } from "./types";
import type { IntegrationKind } from "../types";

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
}

export interface RunnerOutcome {
  outcome: "success" | "partial" | "failure";
  durationMs: number;
  /** New normalized claims the runner produced. Caller (storage layer)
   *  upserts these into Indicator + Evidence tables, idempotent on
   *  (tenantId, sourceId, externalId). */
  claims: NormalizedClaim[];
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
      errorMessage: `No adapter registered for kind "${input.kind}".`,
      errorKind: "permanent",
    };
  }

  const ctx: AdapterContext = {
    tenantId: input.tenantId,
    config: input.config,
    lastPullAt: input.lastPullAt,
    signal: input.signal,
  };

  try {
    const result = await adapter.pull(ctx);
    return {
      outcome: "success",
      durationMs: Date.now() - startedAt,
      claims: result.claims,
      newestObservedAt: result.newestObservedAt,
      quotaUsedPct: result.quotaUsedPct,
    };
  } catch (err) {
    if (isAdapterError(err)) {
      return {
        outcome: "failure",
        durationMs: Date.now() - startedAt,
        claims: [],
        errorMessage: err.message,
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
      errorMessage: err instanceof Error ? err.message : String(err),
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
