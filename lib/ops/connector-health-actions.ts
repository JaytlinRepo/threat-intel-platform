"use server";

import { requirePlatformOperator } from "@/lib/auth/platform-operator-access";
import { isPersistenceEnabled } from "@/lib/persistence/config";
import {
  connectorHealthDisabled,
  getConnectorHealthSnapshot,
  type ConnectorHealthSnapshot,
} from "@/lib/ops/connector-health";

export async function getConnectorHealthAction(input: {
  userId: string;
}): Promise<ConnectorHealthSnapshot> {
  await requirePlatformOperator(input.userId);

  if (!isPersistenceEnabled()) {
    return connectorHealthDisabled();
  }

  return getConnectorHealthSnapshot();
}
