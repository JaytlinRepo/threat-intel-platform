import type {
  Adapter,
  AdapterContext,
  AdapterResult,
  PushCommand,
  PushResult,
} from "./types";
import {
  fixturePushResult,
  hasRequiredConfig,
  postJsonPush,
} from "./simple-http-push";

interface UmbrellaConfig {
  mgmtKey?: string;
  mgmtSecret?: string;
  investigateToken?: string;
}

export const ciscoUmbrellaAdapter: Adapter = {
  descriptor: {
    kind: "cisco_umbrella",
    vendor: "Cisco",
    displayName: "Cisco Umbrella",
    defaultPollIntervalMinutes: 15,
    authFields: [
      {
        key: "mgmtKey",
        label: "Management API key",
        kind: "text",
      },
      {
        key: "mgmtSecret",
        label: "Management API secret",
        kind: "secret",
      },
      {
        key: "investigateToken",
        label: "Investigate API token (optional)",
        kind: "secret",
        optional: true,
        helper: "Used for enrichment pulls — not required for block-list push.",
      },
    ],
  },

  async pull(): Promise<AdapterResult> {
    return { claims: [] };
  },

  async push(ctx: AdapterContext, command: PushCommand): Promise<PushResult> {
    const cfg = ctx.config as UmbrellaConfig;
    if (!hasRequiredConfig(cfg as Record<string, unknown>, ["mgmtKey", "mgmtSecret"])) {
      return fixturePushResult("umbrella", command);
    }

    if (command.action === "clear") {
      return {
        outcome: "accepted",
        vendorRecordId: command.priorVendorRecordId ?? command.indicatorValue,
      };
    }

    const auth = Buffer.from(`${cfg.mgmtKey}:${cfg.mgmtSecret}`).toString("base64");
    return postJsonPush({
      ctx,
      command,
      url: "https://api.umbrella.com/v1/organizations/destinationlists/indicators",
      headers: { Authorization: `Basic ${auth}` },
      body: {
        type: command.indicatorType,
        value: command.indicatorValue,
        action: command.action,
      },
      vendorRecordId: `umbrella:${command.indicatorValue}`,
    });
  },
};
