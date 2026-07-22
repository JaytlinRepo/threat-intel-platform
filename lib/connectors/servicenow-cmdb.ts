// ServiceNow CMDB adapter — ingests configuration items into the tenant asset
// inventory for threat-to-asset correlation and mission-aware recommendations.

import type {
  Adapter,
  AdapterContext,
  AdapterResult,
  NormalizedTenantAsset,
} from "./types";
import { AdapterError } from "./types";
import { seedTenantAssets } from "../seed-org-assets";

interface ServiceNowConfig {
  instanceUrl?: string;
  username?: string;
  password?: string;
}

interface ServiceNowCiRow {
  sys_id?: string;
  name?: string;
  sys_class_name?: string;
  u_business_service?: string;
  u_exposure?: string;
  u_criticality?: string;
  ip_address?: string;
  fqdn?: string;
  short_description?: string;
}

export const servicenowCmdbAdapter: Adapter = {
  descriptor: {
    kind: "servicenow_cmdb",
    vendor: "ServiceNow",
    displayName: "ServiceNow CMDB",
    pullOutput: "tenant_assets",
    defaultPollIntervalMinutes: 60,
    authFields: [
      {
        key: "instanceUrl",
        label: "Instance URL",
        kind: "text",
        helper: "e.g. https://yourcompany.service-now.com",
      },
      {
        key: "username",
        label: "API user",
        kind: "text",
      },
      {
        key: "password",
        label: "API password",
        kind: "secret",
      },
    ],
  },

  async pull(ctx: AdapterContext): Promise<AdapterResult> {
    const cfg = ctx.config as ServiceNowConfig;
    if (!cfg.instanceUrl || !cfg.username || !cfg.password) {
      return fixtureResult();
    }

    const rows = await fetchCmdbRows(cfg, ctx);
    const tenantAssets = rows
      .map(normalizeCmdbRow)
      .filter((a): a is NormalizedTenantAsset => a !== null);

    return { claims: [], tenantAssets };
  },
};

async function fetchCmdbRows(
  cfg: ServiceNowConfig,
  ctx: AdapterContext
): Promise<ServiceNowCiRow[]> {
  const base = cfg.instanceUrl!.replace(/\/$/, "");
  const auth = Buffer.from(`${cfg.username}:${cfg.password}`).toString("base64");
  const http = ctx.fetch ?? fetch;
  const pageSize = 200;
  const maxPages = 100;
  const all: ServiceNowCiRow[] = [];
  let hitPageCap = false;

  for (let page = 0; page < maxPages; page++) {
    const query = new URLSearchParams({
      sysparm_limit: String(pageSize),
      sysparm_offset: String(page * pageSize),
      sysparm_fields:
        "sys_id,name,sys_class_name,u_business_service,u_exposure,u_criticality,ip_address,fqdn,short_description",
    });

    const res = await http(`${base}/api/now/table/cmdb_ci?${query}`, {
      headers: {
        authorization: `Basic ${auth}`,
        accept: "application/json",
      },
      signal: ctx.signal,
    });

    if (res.status === 401 || res.status === 403) {
      throw new AdapterError("auth", `ServiceNow auth failed (${res.status}).`);
    }
    if (res.status === 429) {
      const retry = Number(res.headers.get("retry-after") ?? "120");
      throw new AdapterError("rate_limit", "ServiceNow rate limited.", retry);
    }
    if (!res.ok) {
      throw new AdapterError("transient", `ServiceNow CMDB ${res.status}`);
    }

    const body = (await res.json()) as { result?: ServiceNowCiRow[] };
    const rows = body.result ?? [];
    all.push(...rows);
    if (rows.length < pageSize) break;
    if (page === maxPages - 1) hitPageCap = true;
  }

  if (hitPageCap) {
    throw new AdapterError(
      "transient",
      `ServiceNow CMDB truncated after ${maxPages * pageSize} CIs — raise the page cap or filter the query`
    );
  }

  return all;
}

export function normalizeCmdbRow(row: ServiceNowCiRow): NormalizedTenantAsset | null {
  if (!row.sys_id || !row.name) return null;

  const matchKeys = [
    row.fqdn,
    row.ip_address,
    row.name,
    row.short_description,
    row.sys_class_name,
  ].filter((v): v is string => Boolean(v && v.trim()));

  const className = (row.sys_class_name ?? "").toLowerCase();
  let kind: NormalizedTenantAsset["kind"] = "server";
  if (className.includes("application")) kind = "application";
  else if (className.includes("identity") || className.includes("directory")) kind = "identity";
  else if (className.includes("network") || className.includes("firewall")) kind = "network";

  const exposureRaw = (row.u_exposure ?? "internal").toLowerCase();
  const exposure: NormalizedTenantAsset["exposure"] =
    exposureRaw.includes("internet") || exposureRaw.includes("external")
      ? "internet"
      : exposureRaw.includes("partner")
        ? "partner_only"
        : "internal";

  const critRaw = (row.u_criticality ?? "routine").toLowerCase();
  const criticality: NormalizedTenantAsset["criticality"] =
    critRaw.includes("critical")
      ? "critical"
      : critRaw.includes("high") || critRaw.includes("elevated")
        ? "elevated"
        : "routine";

  return {
    externalId: row.sys_id,
    name: row.name,
    kind,
    exposure,
    criticality,
    businessService: row.u_business_service ?? "Unmapped business service",
    matchKeys,
  };
}

function fixtureResult(): AdapterResult {
  const tenantAssets: NormalizedTenantAsset[] = seedTenantAssets.map((a) => ({
    externalId: `snow_fixture_${a.id}`,
    name: a.name,
    kind: a.kind,
    exposure: a.exposure,
    criticality: a.criticality,
    businessService: a.businessService,
    matchKeys: a.matchKeys,
  }));
  return { claims: [], tenantAssets };
}
