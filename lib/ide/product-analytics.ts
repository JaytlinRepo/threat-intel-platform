/**
 * Lookup first-party product analytics — sessions, page views, clicks, sign-out.
 * No third-party cookies; authenticated beacon only.
 */

import { Prisma } from "@prisma/client";
import { getDb } from "@/lib/db/transaction-context";
import { withTenantContext } from "@/lib/db/tenant-context";

export const LOOKUP_ANALYTICS_KINDS = [
  "session_start",
  "heartbeat",
  "page_view",
  "click",
  "sign_out",
  "session_end",
] as const;

export type LookupAnalyticsKind = (typeof LOOKUP_ANALYTICS_KINDS)[number];

export function isLookupAnalyticsKind(value: string): value is LookupAnalyticsKind {
  return (LOOKUP_ANALYTICS_KINDS as readonly string[]).includes(value);
}

export interface LookupAnalyticsClientEvent {
  kind: LookupAnalyticsKind;
  path?: string;
  target?: string;
  at?: string;
  metadata?: Record<string, unknown>;
}

const MAX_EVENTS_PER_BATCH = 40;
const MAX_PATH_LEN = 240;
const MAX_TARGET_LEN = 120;
const MAX_UA_LEN = 300;

export function sanitizeAnalyticsPath(path: string | undefined): string | null {
  if (!path?.trim()) return null;
  const cleaned = path.trim().slice(0, MAX_PATH_LEN);
  return cleaned.startsWith("/") ? cleaned : `/${cleaned}`;
}

export function sanitizeAnalyticsTarget(target: string | undefined): string | null {
  if (!target?.trim()) return null;
  return target.trim().replace(/\s+/g, " ").slice(0, MAX_TARGET_LEN);
}

function parseClientAt(value: string | undefined): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export async function ingestLookupAnalyticsBatch(input: {
  tenantId: string;
  userId: string;
  clientSessionId: string;
  userAgent?: string | null;
  events: LookupAnalyticsClientEvent[];
}): Promise<{ accepted: number }> {
  const sessionId = input.clientSessionId.trim().slice(0, 64);
  if (!sessionId) return { accepted: 0 };

  const events = input.events
    .filter((event) => isLookupAnalyticsKind(event.kind))
    .slice(0, MAX_EVENTS_PER_BATCH);
  if (events.length === 0) return { accepted: 0 };

  const userAgent = input.userAgent?.trim().slice(0, MAX_UA_LEN) || null;
  const now = new Date();

  return withTenantContext(input.tenantId, async () => {
    const db = getDb();
    const first = events[0];
    const pathStart = sanitizeAnalyticsPath(first.path);

    await db.lookupAnalyticsSession.upsert({
      where: { id: sessionId },
      create: {
        id: sessionId,
        tenantId: input.tenantId,
        userId: input.userId,
        startedAt: now,
        lastSeenAt: now,
        userAgent,
        pathStart,
      },
      update: {
        lastSeenAt: now,
        ...(userAgent ? { userAgent } : {}),
      },
    });

    let endReason: string | null = null;
    for (const event of events) {
      if (event.kind === "sign_out") endReason = "sign_out";
      if (event.kind === "session_end" && !endReason) endReason = "unload";
    }

    if (endReason) {
      await db.lookupAnalyticsSession.update({
        where: { id: sessionId },
        data: {
          endedAt: now,
          endReason,
          lastSeenAt: now,
        },
      });
    } else {
      await db.lookupAnalyticsSession.update({
        where: { id: sessionId },
        data: { lastSeenAt: now },
      });
    }

    await db.lookupAnalyticsEvent.createMany({
      data: events.map((event) => ({
        tenantId: input.tenantId,
        userId: input.userId,
        sessionId,
        kind: event.kind,
        path: sanitizeAnalyticsPath(event.path),
        target: sanitizeAnalyticsTarget(event.target),
        metadata:
          event.metadata && Object.keys(event.metadata).length > 0
            ? (event.metadata as Prisma.InputJsonValue)
            : undefined,
        clientAt: parseClientAt(event.at),
      })),
    });

    return { accepted: events.length };
  });
}

export function sessionDurationMs(input: {
  startedAt: Date;
  endedAt: Date | null;
  lastSeenAt: Date;
}): number {
  const end = input.endedAt ?? input.lastSeenAt;
  return Math.max(0, end.getTime() - input.startedAt.getTime());
}
