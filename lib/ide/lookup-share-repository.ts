/**
 * Persistence for lookup share links. Public read is by token only; owner
 * operations (create / list / revoke) always scope to tenantId + userId.
 */

import { randomBytes } from "node:crypto";
import { prisma } from "@/lib/db/client";
import type { IndicatorType } from "@/lib/types";
import type { IndicatorReport } from "@/lib/indicator-report";
import {
  isShareExpired,
  shareExpiryFrom,
  type LookupShareSnapshot,
  type LookupShareView,
} from "./lookup-share";

/** 24 random bytes → 32-char base64url token (~192 bits, unguessable). */
function generateShareToken(): string {
  return randomBytes(24).toString("base64url");
}

export interface LookupShareSummary {
  token: string;
  indicatorType: IndicatorType;
  indicatorValue: string;
  tlp: string;
  revoked: boolean;
  createdAt: string;
  expiresAt: string;
  viewCount: number;
}

export async function createLookupShare(input: {
  tenantId: string;
  userId: string;
  sessionId: string;
  snapshot: LookupShareSnapshot;
}): Promise<LookupShareSummary> {
  const token = generateShareToken();
  const expiresAt = shareExpiryFrom();
  const row = await prisma.lookupShareLink.create({
    data: {
      token,
      tenantId: input.tenantId,
      userId: input.userId,
      sessionId: input.sessionId,
      indicatorType: input.snapshot.indicatorType,
      indicatorValue: input.snapshot.indicatorValue,
      tlp: input.snapshot.tlp,
      snapshotJson: input.snapshot.report as unknown as object,
      expiresAt,
    },
  });
  return {
    token: row.token,
    indicatorType: row.indicatorType as IndicatorType,
    indicatorValue: row.indicatorValue,
    tlp: row.tlp,
    revoked: row.revoked,
    createdAt: row.createdAt.toISOString(),
    expiresAt: row.expiresAt.toISOString(),
    viewCount: row.viewCount,
  };
}

/** Public read — returns null when the token is unknown, revoked, or expired. */
export async function findLookupShareByToken(token: string): Promise<LookupShareView | null> {
  if (!token) return null;
  const row = await prisma.lookupShareLink.findUnique({ where: { token } });
  if (!row || row.revoked || isShareExpired(row.expiresAt)) return null;

  // Best-effort view counter; never block the render on it.
  void prisma.lookupShareLink
    .update({ where: { token }, data: { viewCount: { increment: 1 } } })
    .catch(() => undefined);

  return {
    token: row.token,
    indicatorType: row.indicatorType as IndicatorType,
    indicatorValue: row.indicatorValue,
    tlp: row.tlp,
    report: row.snapshotJson as unknown as IndicatorReport,
    createdAt: row.createdAt.toISOString(),
    expiresAt: row.expiresAt.toISOString(),
    viewCount: row.viewCount,
  };
}

export async function listLookupShares(
  tenantId: string,
  userId: string
): Promise<LookupShareSummary[]> {
  const rows = await prisma.lookupShareLink.findMany({
    where: { tenantId, userId },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  return rows.map((row) => ({
    token: row.token,
    indicatorType: row.indicatorType as IndicatorType,
    indicatorValue: row.indicatorValue,
    tlp: row.tlp,
    revoked: row.revoked,
    createdAt: row.createdAt.toISOString(),
    expiresAt: row.expiresAt.toISOString(),
    viewCount: row.viewCount,
  }));
}

/** Revoke — scoped to the owner so a token alone can't revoke someone's link. */
export async function revokeLookupShare(
  tenantId: string,
  userId: string,
  token: string
): Promise<boolean> {
  const result = await prisma.lookupShareLink.updateMany({
    where: { token, tenantId, userId, revoked: false },
    data: { revoked: true },
  });
  return result.count > 0;
}

/** Existing active share for a session, if the owner already created one. */
export async function findActiveShareForSession(
  tenantId: string,
  userId: string,
  sessionId: string
): Promise<LookupShareSummary | null> {
  const row = await prisma.lookupShareLink.findFirst({
    where: { tenantId, userId, sessionId, revoked: false },
    orderBy: { createdAt: "desc" },
  });
  if (!row || isShareExpired(row.expiresAt)) return null;
  return {
    token: row.token,
    indicatorType: row.indicatorType as IndicatorType,
    indicatorValue: row.indicatorValue,
    tlp: row.tlp,
    revoked: row.revoked,
    createdAt: row.createdAt.toISOString(),
    expiresAt: row.expiresAt.toISOString(),
    viewCount: row.viewCount,
  };
}
