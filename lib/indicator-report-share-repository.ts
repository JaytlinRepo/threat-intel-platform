/**
 * Persistence for enterprise indicator-report share links.
 */

import { randomBytes } from "node:crypto";
import { prisma } from "@/lib/db/client";
import type { IndicatorType } from "@/lib/types";
import type { IndicatorReport } from "@/lib/indicator-report";
import {
  isShareExpired,
  shareExpiryFrom,
  type IndicatorReportShareSnapshot,
  type IndicatorReportShareView,
} from "@/lib/indicator-report-share";

function generateShareToken(): string {
  return randomBytes(24).toString("base64url");
}

export interface IndicatorReportShareSummary {
  token: string;
  indicatorType: IndicatorType;
  indicatorValue: string;
  tlp: string;
  revoked: boolean;
  createdAt: string;
  expiresAt: string;
  viewCount: number;
}

export async function createIndicatorReportShare(input: {
  tenantId: string;
  userId: string;
  snapshot: IndicatorReportShareSnapshot;
}): Promise<IndicatorReportShareSummary> {
  const token = generateShareToken();
  const expiresAt = shareExpiryFrom();
  const row = await prisma.indicatorReportShareLink.create({
    data: {
      token,
      tenantId: input.tenantId,
      userId: input.userId,
      indicatorId: input.snapshot.indicatorId,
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

export async function findIndicatorReportShareByToken(
  token: string
): Promise<IndicatorReportShareView | null> {
  if (!token) return null;
  const row = await prisma.indicatorReportShareLink.findUnique({ where: { token } });
  if (!row || row.revoked || isShareExpired(row.expiresAt)) return null;

  void prisma.indicatorReportShareLink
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

export async function revokeIndicatorReportShare(
  tenantId: string,
  userId: string,
  token: string
): Promise<boolean> {
  const result = await prisma.indicatorReportShareLink.updateMany({
    where: { token, tenantId, userId, revoked: false },
    data: { revoked: true },
  });
  return result.count > 0;
}
