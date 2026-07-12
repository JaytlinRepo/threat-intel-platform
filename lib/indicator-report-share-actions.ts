"use server";

import { getSessionAuth } from "@/lib/auth/resolve-tenant";
import { isPersistenceEnabled } from "@/lib/persistence/config";
import {
  isShareableTlp,
  type IndicatorReportShareSnapshot,
} from "@/lib/indicator-report-share";
import {
  createIndicatorReportShare,
  revokeIndicatorReportShare,
  type IndicatorReportShareSummary,
} from "@/lib/indicator-report-share-repository";
import type { IndicatorReport } from "@/lib/indicator-report";
import type { IndicatorType, Sensitivity } from "@/lib/types";

export async function createIndicatorReportShareAction(input: {
  indicatorId: string;
  indicatorType: IndicatorType;
  indicatorValue: string;
  report: IndicatorReport;
  sensitivity: Sensitivity;
}): Promise<IndicatorReportShareSummary & { urlPath: string }> {
  if (!isPersistenceEnabled()) {
    throw new Error("Report sharing requires a configured database (persistence).");
  }

  const session = await getSessionAuth();
  if (!session?.userId || !session.tenantId) {
    throw new Error("Sign in to create a shareable report link.");
  }

  if (!isShareableTlp(input.sensitivity)) {
    throw new Error(
      "TLP:RED reports can't be shared to a public link. Lower the marking to share."
    );
  }

  const snapshot: IndicatorReportShareSnapshot = {
    indicatorId: input.indicatorId,
    indicatorType: input.indicatorType,
    indicatorValue: input.indicatorValue,
    tlp: input.sensitivity,
    report: { ...input.report, reportSensitivity: input.sensitivity },
  };

  const summary = await createIndicatorReportShare({
    tenantId: session.tenantId,
    userId: session.userId,
    snapshot,
  });

  return {
    ...summary,
    urlPath: `/shared/reports/${summary.token}`,
  };
}

export async function revokeIndicatorReportShareAction(
  token: string
): Promise<{ revoked: boolean }> {
  if (!isPersistenceEnabled()) {
    throw new Error("Report sharing requires a configured database (persistence).");
  }

  const session = await getSessionAuth();
  if (!session?.userId || !session.tenantId) {
    throw new Error("Sign in to revoke a share link.");
  }

  const revoked = await revokeIndicatorReportShare(
    session.tenantId,
    session.userId,
    token
  );
  return { revoked };
}
