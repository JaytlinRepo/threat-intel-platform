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

interface QradarConfig {
  apiUrl?: string;
  apiToken?: string;
  referenceSetName?: string;
}

export const qradarAdapter: Adapter = {
  descriptor: {
    kind: "qradar",
    vendor: "IBM",
    displayName: "IBM QRadar",
    pullOutput: "workspace_observations",
    defaultPollIntervalMinutes: 10,
    authFields: [
      {
        key: "apiUrl",
        label: "QRadar API URL",
        kind: "text",
        helper: "Console REST API base.",
      },
      {
        key: "apiToken",
        label: "SEC token",
        kind: "secret",
      },
      {
        key: "referenceSetName",
        label: "Reference set name",
        kind: "text",
        helper: "Set that receives pushed indicators.",
      },
    ],
  },

  async pull(): Promise<AdapterResult> {
    return { claims: [], workspaceObservations: [] };
  },

  async push(ctx: AdapterContext, command: PushCommand): Promise<PushResult> {
    const cfg = ctx.config as QradarConfig;
    if (
      !hasRequiredConfig(cfg as Record<string, unknown>, ["apiUrl", "apiToken", "referenceSetName"])
    ) {
      return fixturePushResult("qradar", command);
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
      url: `${base}/api/reference_data/sets/${encodeURIComponent(cfg.referenceSetName!)}/bulk`,
      headers: { SEC: cfg.apiToken! },
      body: {
        name: command.indicatorValue,
        indicator_type: command.indicatorType,
        action: command.action,
      },
      vendorRecordId: `${cfg.referenceSetName}:${command.indicatorValue}`,
    });
  },
};
