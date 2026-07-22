import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/client";
import type { CorpusMemberRow, PlatformCorpusId } from "./types";
import { CORPUS_FRESHNESS_TTL_MS } from "./types";

/** Narrow surface used by corpus ingest — injectable for unit tests. */
export type CorpusDb = {
  $transaction: (
    fn: (tx: CorpusDb) => Promise<unknown>,
    options?: { timeout?: number }
  ) => Promise<unknown>;
  platformCorpusSnapshot: {
    findUnique: (args: {
      where: { corpusId: string };
    }) => Promise<{
      corpusId: string;
      snapshottedAt: Date;
      memberCount: number;
      status: string;
      sourceUrl: string | null;
      error: string | null;
    } | null>;
    upsert: (args: {
      where: { corpusId: string };
      create: {
        corpusId: string;
        snapshottedAt: Date;
        memberCount: number;
        sourceUrl: string | null;
        status: string;
        error: string | null;
      };
      update: Partial<{
        snapshottedAt: Date;
        memberCount: number;
        sourceUrl: string | null;
        status: string;
        error: string | null;
      }>;
    }) => Promise<unknown>;
  };
  platformCorpusMember: {
    findUnique: (args: {
      where: {
        corpusId_valueKind_value: {
          corpusId: string;
          valueKind: string;
          value: string;
        };
      };
    }) => Promise<{
      firstSeen: Date | null;
      metadata: unknown;
    } | null>;
    deleteMany: (args: { where: { corpusId: string } }) => Promise<unknown>;
    createMany: (args: {
      data: Array<{
        corpusId: string;
        valueKind: string;
        value: string;
        firstSeen: Date | null;
        metadata?: unknown;
        snapshottedAt: Date;
      }>;
      skipDuplicates?: boolean;
    }) => Promise<unknown>;
  };
};

export type CorpusSnapshotMeta = {
  corpusId: PlatformCorpusId;
  snapshottedAt: Date;
  memberCount: number;
  status: string;
  sourceUrl: string | null;
  error: string | null;
};

export async function getCorpusSnapshot(
  corpusId: PlatformCorpusId,
  db: CorpusDb = prisma as unknown as CorpusDb
): Promise<CorpusSnapshotMeta | null> {
  const row = await db.platformCorpusSnapshot.findUnique({
    where: { corpusId },
  });
  if (!row) return null;
  return {
    corpusId,
    snapshottedAt: row.snapshottedAt,
    memberCount: row.memberCount,
    status: row.status,
    sourceUrl: row.sourceUrl,
    error: row.error,
  };
}

/** True when a ready snapshot exists and is within its freshness TTL. */
export async function isCorpusFresh(
  corpusId: PlatformCorpusId,
  nowMs = Date.now(),
  db: CorpusDb = prisma as unknown as CorpusDb
): Promise<boolean> {
  const snap = await getCorpusSnapshot(corpusId, db);
  if (!snap || snap.status !== "ready" || snap.memberCount <= 0) return false;
  const age = nowMs - snap.snapshottedAt.getTime();
  return age >= 0 && age < CORPUS_FRESHNESS_TTL_MS[corpusId];
}

export async function lookupCorpusMember(
  input: {
    corpusId: PlatformCorpusId;
    valueKind: string;
    value: string;
  },
  db: CorpusDb = prisma as unknown as CorpusDb
): Promise<{
  present: boolean;
  snapshottedAt: Date;
  memberCount: number;
  firstSeen: Date | null;
  metadata: Record<string, unknown> | null;
} | null> {
  const snap = await getCorpusSnapshot(input.corpusId, db);
  if (!snap || snap.status !== "ready") return null;

  const member = await db.platformCorpusMember.findUnique({
    where: {
      corpusId_valueKind_value: {
        corpusId: input.corpusId,
        valueKind: input.valueKind,
        value: input.value,
      },
    },
  });

  return {
    present: Boolean(member),
    snapshottedAt: snap.snapshottedAt,
    memberCount: snap.memberCount,
    firstSeen: member?.firstSeen ?? null,
    metadata: (member?.metadata as Record<string, unknown> | null) ?? null,
  };
}

/** Replace all members for a corpus in one transaction (delete + createMany). */
export async function replaceCorpusSnapshot(
  input: {
    corpusId: PlatformCorpusId;
    sourceUrl: string;
    snapshottedAt: Date;
    members: CorpusMemberRow[];
  },
  db: CorpusDb = prisma as unknown as CorpusDb
): Promise<void> {
  const { corpusId, sourceUrl, snapshottedAt, members } = input;
  await db.$transaction(async (tx) => {
    await tx.platformCorpusMember.deleteMany({ where: { corpusId } });
    if (members.length > 0) {
      const chunkSize = 2000;
      for (let i = 0; i < members.length; i += chunkSize) {
        const chunk = members.slice(i, i + chunkSize);
        await tx.platformCorpusMember.createMany({
          data: chunk.map((m) => ({
            corpusId,
            valueKind: m.valueKind,
            value: m.value,
            firstSeen: m.firstSeen ?? null,
            metadata:
              m.metadata === null || m.metadata === undefined
                ? undefined
                : (m.metadata as Prisma.InputJsonValue),
            snapshottedAt,
          })),
          skipDuplicates: true,
        });
      }
    }
    await tx.platformCorpusSnapshot.upsert({
      where: { corpusId },
      create: {
        corpusId,
        snapshottedAt,
        memberCount: members.length,
        sourceUrl,
        status: "ready",
        error: null,
      },
      update: {
        snapshottedAt,
        memberCount: members.length,
        sourceUrl,
        status: "ready",
        error: null,
      },
    });
  });
}

export async function markCorpusSyncFailed(
  corpusId: PlatformCorpusId,
  sourceUrl: string,
  error: string,
  db: CorpusDb = prisma as unknown as CorpusDb
): Promise<void> {
  await db.platformCorpusSnapshot.upsert({
    where: { corpusId },
    create: {
      corpusId,
      snapshottedAt: new Date(0),
      memberCount: 0,
      sourceUrl,
      status: "failed",
      error: error.slice(0, 2000),
    },
    update: {
      status: "failed",
      error: error.slice(0, 2000),
      sourceUrl,
    },
  });
}
