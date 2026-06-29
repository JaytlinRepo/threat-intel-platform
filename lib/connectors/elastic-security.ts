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

interface ElasticSecurityConfig {
  url?: string;
  apiKey?: string;
  indicatorIndex?: string;
}

export const elasticSecurityAdapter: Adapter = {
  descriptor: {
    kind: "elastic_security",
    vendor: "Elastic",
    displayName: "Elastic Security",
    pullOutput: "workspace_observations",
    defaultPollIntervalMinutes: 10,
    authFields: [
      {
        key: "url",
        label: "Elasticsearch URL",
        kind: "text",
        helper: "Cluster endpoint, e.g. https://elastic.partner.example:9200",
      },
      {
        key: "apiKey",
        label: "API key",
        kind: "secret",
      },
      {
        key: "indicatorIndex",
        label: "Indicator index (optional)",
        kind: "text",
        optional: true,
        helper: "Defaults to .threatgrid-indicators",
      },
    ],
  },

  async pull(): Promise<AdapterResult> {
    return { claims: [], workspaceObservations: [] };
  },

  async push(ctx: AdapterContext, command: PushCommand): Promise<PushResult> {
    const cfg = ctx.config as ElasticSecurityConfig;
    if (!hasRequiredConfig(cfg as Record<string, unknown>, ["url", "apiKey"])) {
      return fixturePushResult("elastic", command);
    }

    if (command.action === "clear") {
      return {
        outcome: "accepted",
        vendorRecordId: command.priorVendorRecordId ?? command.indicatorValue,
      };
    }

    const base = cfg.url!.replace(/\/$/, "");
    const index = cfg.indicatorIndex?.trim() || ".threatgrid-indicators";
    const docId = `${command.indicatorType}:${command.indicatorValue}`;
    return postJsonPush({
      ctx,
      command,
      url: `${base}/${index}/_doc/${encodeURIComponent(docId)}`,
      headers: { Authorization: `ApiKey ${cfg.apiKey}` },
      body: {
        "@timestamp": new Date().toISOString(),
        indicator_type: command.indicatorType,
        indicator_value: command.indicatorValue,
        action: command.action,
        verdict_score: command.verdictScore,
        tenant_id: ctx.tenantId,
      },
      vendorRecordId: docId,
    });
  },
};
