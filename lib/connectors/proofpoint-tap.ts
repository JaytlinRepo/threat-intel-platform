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

interface ProofpointConfig {
  apiBaseUrl?: string;
  apiUser?: string;
  apiKey?: string;
}

export const proofpointTapAdapter: Adapter = {
  descriptor: {
    kind: "proofpoint_tap",
    vendor: "Proofpoint",
    displayName: "Proofpoint TAP",
    defaultPollIntervalMinutes: 15,
    authFields: [
      {
        key: "apiBaseUrl",
        label: "API base URL",
        kind: "text",
        helper: "Proofpoint TAP API host for your tenant.",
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
    const cfg = ctx.config as ProofpointConfig;
    if (
      !hasRequiredConfig(cfg as Record<string, unknown>, ["apiBaseUrl", "apiUser", "apiKey"])
    ) {
      return fixturePushResult("proofpoint", command);
    }

    if (command.action === "clear") {
      return {
        outcome: "accepted",
        vendorRecordId: command.priorVendorRecordId ?? command.indicatorValue,
      };
    }

    const base = cfg.apiBaseUrl!.replace(/\/$/, "");
    const auth = Buffer.from(`${cfg.apiUser}:${cfg.apiKey}`).toString("base64");
    return postJsonPush({
      ctx,
      command,
      url: `${base}/v2/threat-intel/indicators`,
      headers: { Authorization: `Basic ${auth}` },
      body: {
        type: command.indicatorType,
        value: command.indicatorValue,
        disposition: command.action,
        score: command.verdictScore,
      },
      vendorRecordId: `pp:${command.indicatorValue}`,
    });
  },
};
