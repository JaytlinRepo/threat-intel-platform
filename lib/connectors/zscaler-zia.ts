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

interface ZscalerConfig {
  apiUrl?: string;
  apiUser?: string;
  apiKey?: string;
}

export const zscalerZiaAdapter: Adapter = {
  descriptor: {
    kind: "zscaler_zia",
    vendor: "Zscaler",
    displayName: "Zscaler Internet Access",
    defaultPollIntervalMinutes: 15,
    authFields: [
      {
        key: "apiUrl",
        label: "ZIA API URL",
        kind: "text",
        helper: "Cloud name API endpoint, e.g. https://zsapi.zscaler.net",
      },
      {
        key: "apiUser",
        label: "API user",
        kind: "text",
      },
      {
        key: "apiKey",
        label: "API key",
        kind: "secret",
      },
    ],
  },

  async pull(): Promise<AdapterResult> {
    return { claims: [] };
  },

  async push(ctx: AdapterContext, command: PushCommand): Promise<PushResult> {
    const cfg = ctx.config as ZscalerConfig;
    if (!hasRequiredConfig(cfg as Record<string, unknown>, ["apiUrl", "apiUser", "apiKey"])) {
      return fixturePushResult("zscaler", command);
    }

    if (command.action === "clear") {
      return {
        outcome: "accepted",
        vendorRecordId: command.priorVendorRecordId ?? command.indicatorValue,
      };
    }

    const base = cfg.apiUrl!.replace(/\/$/, "");
    return postJsonPush({
      ctx,
      command,
      url: `${base}/api/v1/urlCategories/custom/indicators`,
      headers: {
        "X-API-Key": cfg.apiKey!,
        "X-API-User": cfg.apiUser!,
      },
      body: {
        indicatorType: command.indicatorType,
        indicatorValue: command.indicatorValue,
        action: command.action,
      },
      vendorRecordId: `zia:${command.indicatorValue}`,
    });
  },
};
