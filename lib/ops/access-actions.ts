"use server";

import { isAuthenticatedPlatformOperator } from "@/lib/auth/platform-operator-access";
import {
  isCustomerEnrollmentUiEnabled,
  isOpsConsoleEnabled,
} from "@/lib/ops/console-enabled";

export type OpsAccess = {
  consoleEnabled: boolean;
  isOperator: boolean;
  enrollmentEnabled: boolean;
  /** May use any /ops page */
  canAccessOps: boolean;
};

export async function getOpsAccessAction(input: {
  userId: string;
}): Promise<OpsAccess> {
  const consoleEnabled = isOpsConsoleEnabled();
  const enrollmentEnabled = isCustomerEnrollmentUiEnabled();
  const isOperator = consoleEnabled
    ? await isAuthenticatedPlatformOperator(input.userId)
    : false;
  return {
    consoleEnabled,
    isOperator,
    enrollmentEnabled,
    canAccessOps: consoleEnabled && isOperator,
  };
}
