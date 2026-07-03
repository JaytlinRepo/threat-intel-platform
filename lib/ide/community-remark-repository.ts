import { prisma } from "@/lib/db/client";
import type { IndicatorType } from "@/lib/types";
import {
  LOOKUP_REMARK_COOLDOWN_MS,
  LOOKUP_REMARK_DEDUP_WINDOW_MS,
  type LookupCommunityRemarkRecord,
  type LookupRemarkKind,
  remarkBodiesMatch,
} from "./community-remarks";

function mapRow(row: {
  id: string;
  indicatorType: string;
  normalizedValue: string;
  userId: string;
  authorName: string;
  remarkKind: string;
  body: string;
  observedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}): LookupCommunityRemarkRecord {
  return {
    id: row.id,
    indicatorType: row.indicatorType as IndicatorType,
    normalizedValue: row.normalizedValue,
    userId: row.userId,
    authorName: row.authorName,
    remarkKind: row.remarkKind as LookupRemarkKind,
    body: row.body,
    observedAt: row.observedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function listLookupCommunityRemarks(input: {
  indicatorType: IndicatorType;
  normalizedValue: string;
  limit?: number;
}): Promise<LookupCommunityRemarkRecord[]> {
  const rows = await prisma.lookupCommunityRemark.findMany({
    where: {
      indicatorType: input.indicatorType,
      normalizedValue: input.normalizedValue,
    },
    orderBy: { createdAt: "desc" },
    take: input.limit ?? 50,
  });
  return rows.map(mapRow);
}

export async function countLookupCommunityRemarks(input: {
  indicatorType: IndicatorType;
  normalizedValue: string;
}): Promise<number> {
  return prisma.lookupCommunityRemark.count({
    where: {
      indicatorType: input.indicatorType,
      normalizedValue: input.normalizedValue,
    },
  });
}

export async function postLookupCommunityRemark(input: {
  indicatorType: IndicatorType;
  normalizedValue: string;
  userId: string;
  authorName: string;
  remarkKind: LookupRemarkKind;
  body: string;
  observedAt: Date | null;
}): Promise<
  | { ok: true; record: LookupCommunityRemarkRecord; deduped: boolean }
  | { ok: false; error: string }
> {
  const now = Date.now();
  const recent = await prisma.lookupCommunityRemark.findFirst({
    where: {
      userId: input.userId,
      indicatorType: input.indicatorType,
      normalizedValue: input.normalizedValue,
      createdAt: { gte: new Date(now - LOOKUP_REMARK_DEDUP_WINDOW_MS) },
    },
    orderBy: { createdAt: "desc" },
  });

  if (recent && remarkBodiesMatch(recent.body, input.body)) {
    const row = await prisma.lookupCommunityRemark.update({
      where: { id: recent.id },
      data: {
        remarkKind: input.remarkKind,
        observedAt: input.observedAt,
        updatedAt: new Date(),
      },
    });
    return { ok: true, record: mapRow(row), deduped: true };
  }

  if (recent && now - recent.createdAt.getTime() < LOOKUP_REMARK_COOLDOWN_MS) {
    const minutesLeft = Math.ceil(
      (LOOKUP_REMARK_COOLDOWN_MS - (now - recent.createdAt.getTime())) / 60_000
    );
    return {
      ok: false,
      error: `Wait ${minutesLeft} minute${minutesLeft === 1 ? "" : "s"} before adding another remark on this indicator.`,
    };
  }

  const row = await prisma.lookupCommunityRemark.create({
    data: {
      indicatorType: input.indicatorType,
      normalizedValue: input.normalizedValue,
      userId: input.userId,
      authorName: input.authorName,
      remarkKind: input.remarkKind,
      body: input.body,
      observedAt: input.observedAt,
    },
  });
  return { ok: true, record: mapRow(row), deduped: false };
}
