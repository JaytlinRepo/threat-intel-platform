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

interface SentinelOneConfig {
  apiUrl?: string;
  apiToken?: string;
}

export const sentineloneAdapter: Adapter = {
  descriptor: {
    kind: "sentinelone",
    vendor: "SentinelOne",
    displayName: "SentinelOne",
    defaultPollIntervalMinutes: 15,
    authFields: [
      {
        key: "apiUrl",
        label: "Management API URL",
        kind: "text",
        helper: "Console API base, e.g. https://usea1-partner.sentinelone.net",
      },
      {
        key: "apiToken",
        label: "API token",
        kind: "secret",
        helper: "Token with threat-intel / blocklist write scope.",
      },
    ],
  },

  async pull(): Promise<AdapterResult> {
    return { claims: [] };
  },

  async push(ctx: AdapterContext, command: PushCommand): Promise<PushResult> {
    const cfg = ctx.config as SentinelOneConfig;
    if (!hasRequiredConfig(cfg as Record<string, unknown>, ["apiUrl", "apiToken"])) {
      return fixturePushResult("sentinelone", command);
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
      url: `${base}/web/api/v2.1/threat-intelligence/iocs`,
      headers: { Authorization: `ApiToken ${cfg.apiToken}` },
      body: {
        data: [
          {
            type: command.indicatorType,
            value: command.indicatorValue,
            action: command.action,
            score: command.verdictScore,
          },
        ],
      },
      vendorRecordId: `s1:${command.indicatorValue}`,
    });
  },
};
