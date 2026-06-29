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

interface PanoramaConfig {
  apiUrl?: string;
  apiKey?: string;
  edlName?: string;
}

export const panoramaAdapter: Adapter = {
  descriptor: {
    kind: "panorama",
    vendor: "Palo Alto Networks",
    displayName: "Palo Alto Panorama",
    defaultPollIntervalMinutes: 15,
    authFields: [
      {
        key: "apiUrl",
        label: "Panorama API URL",
        kind: "text",
        helper: "Management API base, e.g. https://panorama.partner.example",
      },
      {
        key: "apiKey",
        label: "API key",
        kind: "secret",
      },
      {
        key: "edlName",
        label: "External dynamic list name",
        kind: "text",
        helper: "EDL that receives pushed indicators.",
      },
    ],
  },

  async pull(): Promise<AdapterResult> {
    return { claims: [] };
  },

  async push(ctx: AdapterContext, command: PushCommand): Promise<PushResult> {
    const cfg = ctx.config as PanoramaConfig;
    if (!hasRequiredConfig(cfg as Record<string, unknown>, ["apiUrl", "apiKey", "edlName"])) {
      return fixturePushResult("panorama", command);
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
      url: `${base}/restapi/v10.2/Objects/ExternalDynamicLists`,
      headers: { "X-PAN-KEY": cfg.apiKey! },
      body: {
        edl: cfg.edlName,
        indicator_type: command.indicatorType,
        indicator_value: command.indicatorValue,
        action: command.action,
        verdict_score: command.verdictScore,
      },
      vendorRecordId: `${cfg.edlName}:${command.indicatorValue}`,
    });
  },
};
