import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CorpusDb } from "@/lib/platform-corpus/repository";
import {
  getCorpusSnapshot,
  markCorpusSyncFailed,
  replaceCorpusSnapshot,
} from "@/lib/platform-corpus/repository";
import { syncOneCorpus } from "@/lib/platform-corpus/sync";

type MemberRow = {
  id: string;
  corpusId: string;
  valueKind: string;
  value: string;
  firstSeen: Date | null;
  metadata: unknown;
  snapshottedAt: Date;
};

type SnapshotRow = {
  corpusId: string;
  snapshottedAt: Date;
  memberCount: number;
  sourceUrl: string | null;
  status: string;
  error: string | null;
};

function createMemoryDb() {
  const members = new Map<string, MemberRow>();
  const snapshots = new Map<string, SnapshotRow>();

  function memberKey(corpusId: string, valueKind: string, value: string) {
    return `${corpusId}|${valueKind}|${value}`;
  }

  const self: CorpusDb = {
    $transaction: async (fn) => fn(self),
    platformCorpusSnapshot: {
      findUnique: async ({ where }) => snapshots.get(where.corpusId) ?? null,
      upsert: async ({ where, create, update }) => {
        const existing = snapshots.get(where.corpusId);
        if (!existing) {
          snapshots.set(where.corpusId, create);
          return create;
        }
        const next = { ...existing, ...update };
        snapshots.set(where.corpusId, next);
        return next;
      },
    },
    platformCorpusMember: {
      findUnique: async ({ where }) => {
        const k = where.corpusId_valueKind_value;
        return members.get(memberKey(k.corpusId, k.valueKind, k.value)) ?? null;
      },
      deleteMany: async ({ where }) => {
        for (const key of [...members.keys()]) {
          if (key.startsWith(`${where.corpusId}|`)) members.delete(key);
        }
        return { count: 0 };
      },
      createMany: async ({ data }) => {
        for (const row of data) {
          const key = memberKey(row.corpusId, row.valueKind, row.value);
          members.set(key, {
            id: key,
            corpusId: row.corpusId,
            valueKind: row.valueKind,
            value: row.value,
            firstSeen: row.firstSeen ?? null,
            metadata: row.metadata ?? null,
            snapshottedAt: row.snapshottedAt,
          });
        }
        return { count: data.length };
      },
    },
  };

  return { db: self, members, snapshots };
}

describe("platform corpus ingest", () => {
  let memory: ReturnType<typeof createMemoryDb>;

  beforeEach(() => {
    memory = createMemoryDb();
  });

  it("replaceCorpusSnapshot leaves exactly one snapshot per corpus and replaces members", async () => {
    await replaceCorpusSnapshot(
      {
        corpusId: "openphish",
        sourceUrl: "https://example.test/feed.txt",
        snapshottedAt: new Date("2026-07-20T03:00:00.000Z"),
        members: [
          { valueKind: "url", value: "https://a.example/1" },
          { valueKind: "domain", value: "a.example" },
        ],
      },
      memory.db
    );

    await replaceCorpusSnapshot(
      {
        corpusId: "openphish",
        sourceUrl: "https://example.test/feed.txt",
        snapshottedAt: new Date("2026-07-21T03:00:00.000Z"),
        members: [{ valueKind: "url", value: "https://b.example/2" }],
      },
      memory.db
    );

    const openphishSnapshots = [...memory.snapshots.values()].filter(
      (s) => s.corpusId === "openphish"
    );
    expect(openphishSnapshots).toHaveLength(1);
    expect(openphishSnapshots[0]!.memberCount).toBe(1);
    expect(openphishSnapshots[0]!.snapshottedAt.toISOString()).toBe(
      "2026-07-21T03:00:00.000Z"
    );
    expect(openphishSnapshots[0]!.status).toBe("ready");

    const openphishMembers = [...memory.members.values()].filter(
      (m) => m.corpusId === "openphish"
    );
    expect(openphishMembers).toHaveLength(1);
    expect(openphishMembers[0]!.value).toBe("https://b.example/2");
  });

  it("failed fetch leaves the prior ready snapshot members intact", async () => {
    await replaceCorpusSnapshot(
      {
        corpusId: "tor_exit",
        sourceUrl: "https://check.torproject.org/torbulkexitlist",
        snapshottedAt: new Date("2026-07-21T01:00:00.000Z"),
        members: [
          { valueKind: "ip", value: "1.1.1.1" },
          { valueKind: "ip", value: "2.2.2.2" },
        ],
      },
      memory.db
    );

    const prior = await getCorpusSnapshot("tor_exit", memory.db);
    expect(prior?.memberCount).toBe(2);
    expect(prior?.status).toBe("ready");

    const failingFetch = vi.fn(
      async () => new Response("", { status: 503 })
    ) as unknown as typeof fetch;
    const result = await syncOneCorpus("tor_exit", undefined, failingFetch, memory.db);
    expect(result.ok).toBe(false);

    const after = await getCorpusSnapshot("tor_exit", memory.db);
    expect(after?.status).toBe("failed");
    expect(after?.error).toMatch(/HTTP 503/);
    expect([...memory.members.values()].filter((m) => m.corpusId === "tor_exit")).toHaveLength(
      2
    );

    await markCorpusSyncFailed(
      "feodo",
      "https://feodo.example/list.json",
      "boom",
      memory.db
    );
    expect([...memory.members.values()].filter((m) => m.corpusId === "tor_exit")).toHaveLength(
      2
    );
  });
});
