"use server";

import { requirePlatformOperator } from "@/lib/auth/platform-operator-access";
import { isOpsConsoleEnabled } from "@/lib/ops/console-enabled";
import { isPersistenceEnabled } from "@/lib/persistence/config";
import {
  listLookupProductUpdateRecipients,
  sendLookupProductUpdateBlast,
  type ProductUpdateContent,
  type ProductUpdateSendResult,
} from "@/lib/ide/lookup-product-update-notifications";
import {
  listEnterpriseProductUpdateRecipients,
  sendEnterpriseProductUpdateBlast,
} from "@/lib/enterprise/product-update-notifications";

export type ProductUpdateAudience = "lookup" | "enterprise";

function assertOpsConsole(): void {
  if (!isOpsConsoleEnabled()) {
    throw new Error("Ops console is not enabled on this deployment");
  }
}

export async function opsCountProductUpdateRecipientsAction(input: {
  userId: string;
  audience: ProductUpdateAudience;
}): Promise<{ count: number }> {
  assertOpsConsole();
  await requirePlatformOperator(input.userId);
  if (!isPersistenceEnabled()) return { count: 0 };
  const recipients =
    input.audience === "enterprise"
      ? await listEnterpriseProductUpdateRecipients()
      : await listLookupProductUpdateRecipients();
  return { count: recipients.length };
}

export async function opsSendProductUpdateAction(input: {
  userId: string;
  audience: ProductUpdateAudience;
  content: ProductUpdateContent;
  dryRun?: boolean;
  confirmPhrase?: string;
}): Promise<ProductUpdateSendResult> {
  assertOpsConsole();
  await requirePlatformOperator(input.userId);
  if (!isPersistenceEnabled()) {
    throw new Error("Persistence is required to send product updates");
  }
  if (input.audience === "enterprise") {
    return sendEnterpriseProductUpdateBlast({
      content: input.content,
      dryRun: input.dryRun,
      confirmPhrase: input.confirmPhrase,
    });
  }
  return sendLookupProductUpdateBlast({
    content: input.content,
    dryRun: input.dryRun,
    confirmPhrase: input.confirmPhrase,
  });
}
