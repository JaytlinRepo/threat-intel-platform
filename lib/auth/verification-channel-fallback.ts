/**
 * Cross-channel account verification backup.
 * If SMS fails, send email (and vice versa) so either unlock path still works.
 */

export type ChannelSendResult = {
  delivered: boolean;
  error?: string;
  devCode?: string;
  devLink?: string;
};

export type DualChannelSendResult = {
  primary: ChannelSendResult;
  backup?: ChannelSendResult;
  /** True when the backup channel was attempted because primary did not deliver. */
  usedBackup: boolean;
};

export async function sendWithChannelBackup(input: {
  primary: () => Promise<ChannelSendResult>;
  backup: () => Promise<ChannelSendResult>;
}): Promise<DualChannelSendResult> {
  let primary: ChannelSendResult;
  try {
    primary = await input.primary();
  } catch (error: unknown) {
    primary = {
      delivered: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }

  if (primary.delivered || primary.devCode || primary.devLink) {
    return { primary, usedBackup: false };
  }

  let backup: ChannelSendResult;
  try {
    backup = await input.backup();
  } catch (error: unknown) {
    backup = {
      delivered: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }

  return { primary, backup, usedBackup: true };
}

export function describeDualChannelResult(
  result: DualChannelSendResult,
  labels: { primary: "email" | "sms"; backup: "email" | "sms" }
): string {
  if (result.primary.delivered || result.primary.devCode || result.primary.devLink) {
    return labels.primary === "sms"
      ? "Verification code sent by text."
      : "Verification email sent.";
  }

  if (result.usedBackup && (result.backup?.delivered || result.backup?.devLink || result.backup?.devCode)) {
    if (labels.backup === "email") {
      return "Text delivery failed — we emailed a verification link instead.";
    }
    return "Email delivery failed — we texted a verification code instead.";
  }

  const primaryError = result.primary.error;
  const backupError = result.backup?.error;
  if (primaryError && backupError) {
    return `Could not deliver verification by ${labels.primary} or ${labels.backup}. ${primaryError}`;
  }
  return primaryError ?? backupError ?? "Verification delivery failed.";
}
