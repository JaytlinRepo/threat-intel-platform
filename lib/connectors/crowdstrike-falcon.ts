// CrowdStrike Falcon push adapter — second outbound (D&R) adapter after
// Defender XDR. Sends custom IOCs to the customer's Falcon tenant when the
// platform promotes an indicator past the configured severity threshold.
//
// API ref:
//   POST {base}/oauth2/token
//   POST {base}/iocs/entities/indicators/v1
//   DELETE {base}/iocs/entities/indicators/v1?ids={id}
//
// PushAction → Falcon action mapping:
//   block   → prevent  (severity: high)
//   monitor → detect   (severity: informational)
//   alert   → detect   (severity: medium)
//   clear   → DELETE by priorVendorRecordId

import type {
  Adapter,
  AdapterContext,
  AdapterResult,
  NormalizedClaim,
  PushCommand,
  PushResult,
} from "./types";
import { AdapterError } from "./types";
import type { IndicatorType } from "../types";
import {
  crowdstrikeDetectionsFixture,
  normalizeFalconDetections,
} from "./crowdstrike-detections";

const DEFAULT_BASE = "https://api.crowdstrike.com";

interface CrowdStrikeConfig {
  clientId?: string;
  clientSecret?: string;
  /** Override for GovCloud / EU tenants. */
  apiBaseUrl?: string;
}

type FalconIocType = "ipv4" | "domain" | "url" | "sha256" | "md5";

const TYPE_MAP: Partial<Record<IndicatorType, FalconIocType>> = {
  ip: "ipv4",
  domain: "domain",
  url: "url",
  hash_sha256: "sha256",
  hash_md5: "md5",
};

interface FalconActionMapping {
  action: "prevent" | "detect";
  severity: "high" | "medium" | "low" | "informational";
}

const ACTION_MAP: Partial<Record<PushCommand["action"], FalconActionMapping>> = {
  block: { action: "prevent", severity: "high" },
  monitor: { action: "detect", severity: "informational" },
  alert: { action: "detect", severity: "medium" },
};

export const crowdstrikeFalconAdapter: Adapter = {
  descriptor: {
    kind: "crowdstrike_falcon",
    vendor: "CrowdStrike",
    displayName: "CrowdStrike Falcon",
    // Detections pull (environment observations) + outbound IOC push, plus
    // intel claims — same D&R shape as Splunk ES.
    pullOutput: "both",
    defaultPollIntervalMinutes: 15,
    authFields: [
      {
        key: "clientId",
        label: "API client ID",
        kind: "text",
        helper: "Falcon API client with IOC Manager (write) scope.",
      },
      {
        key: "clientSecret",
        label: "API client secret",
        kind: "secret",
      },
      {
        key: "apiBaseUrl",
        label: "API base URL (optional)",
        kind: "text",
        optional: true,
        helper: "Defaults to https://api.crowdstrike.com — override for GovCloud / EU.",
      },
    ],
  },

  async pull(ctx: AdapterContext): Promise<AdapterResult> {
    const cfg = ctx.config as CrowdStrikeConfig;
    const workspaceId = ctx.workspaceId ?? (ctx.config.workspaceId as string | undefined);
    // Detections → workspace observations (environment truth). Fixture when
    // unconfigured; live two-step Alerts API pull lands in a follow-up.
    const workspaceObservations =
      !cfg.clientId || !cfg.clientSecret
        ? workspaceId
          ? normalizeFalconDetections(crowdstrikeDetectionsFixture(), workspaceId, ctx.lastPullAt)
          : []
        : [];

    if (!cfg.clientId || !cfg.clientSecret) {
      const fixture = fixturePullResult();
      return { ...fixture, workspaceObservations };
    }
    // Live Falcon intel + detections pull lands in a follow-up — connector CVE bundles wire through hints.cveLinks.
    return { claims: [], workspaceObservations };
  },

  async push(ctx: AdapterContext, command: PushCommand): Promise<PushResult> {
    const cfg = ctx.config as CrowdStrikeConfig;
    if (!cfg.clientId || !cfg.clientSecret) {
      return fixturePushResult(command);
    }

    const base = (cfg.apiBaseUrl?.trim() || DEFAULT_BASE).replace(/\/$/, "");

    if (command.action === "clear" && !command.priorVendorRecordId) {
      return {
        outcome: "rejected",
        errorMessage:
          "CrowdStrike clear requires priorVendorRecordId — the id returned from the original push.",
      };
    }

    const token = await exchangeToken(
      { base, clientId: cfg.clientId, clientSecret: cfg.clientSecret },
      ctx.signal
    );

    if (command.action === "clear") {
      const priorId = command.priorVendorRecordId!;
      const delRes = await fetch(
        `${base}/iocs/entities/indicators/v1?ids=${encodeURIComponent(priorId)}`,
        {
          method: "DELETE",
          headers: { authorization: `Bearer ${token}` },
          signal: ctx.signal,
        }
      );
      if (delRes.status === 404) {
        return { outcome: "duplicate", errorMessage: "Already cleared (404)" };
      }
      if (delRes.status === 401 || delRes.status === 403) {
        throw new AdapterError("auth", "CrowdStrike rejected the bearer token");
      }
      if (!delRes.ok) {
        throw new AdapterError("transient", `CrowdStrike DELETE ${delRes.status}`);
      }
      return { outcome: "accepted", vendorRecordId: priorId };
    }

    const falconType = TYPE_MAP[command.indicatorType];
    if (!falconType) {
      return {
        outcome: "rejected",
        errorMessage: `CrowdStrike custom IOCs do not support ${command.indicatorType}.`,
      };
    }
    const mapped = ACTION_MAP[command.action];
    if (!mapped) {
      return {
        outcome: "rejected",
        errorMessage: `Unsupported push action: ${command.action}`,
      };
    }

    const res = await fetch(`${base}/iocs/entities/indicators/v1`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        accept: "application/json",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        indicators: [
          {
            type: falconType,
            value: command.indicatorValue,
            action: mapped.action,
            severity: mapped.severity,
            description: `Platform push · ${command.indicatorType} · verdict ${Math.round(
              command.verdictScore
            )}`,
            platforms: ["windows", "mac", "linux"],
          },
        ],
      }),
      signal: ctx.signal,
    });

    if (res.status === 401 || res.status === 403) {
      throw new AdapterError("auth", "CrowdStrike rejected the bearer token");
    }
    if (res.status === 409) {
      return { outcome: "duplicate" };
    }
    if (res.status === 429) {
      const retry = Number(res.headers.get("retry-after") ?? "60");
      throw new AdapterError("rate_limit", "CrowdStrike rate limit", retry);
    }
    if (res.status >= 500) {
      throw new AdapterError("transient", `CrowdStrike ${res.status}`);
    }
    if (!res.ok) {
      return {
        outcome: "rejected",
        errorMessage: `CrowdStrike ${res.status}`,
      };
    }

    const body = (await res.json()) as { resources?: string[] };
    return {
      outcome: "accepted",
      vendorRecordId: body.resources?.[0],
    };
  },
};

async function exchangeToken(
  cfg: { base: string; clientId: string; clientSecret: string },
  signal: AbortSignal | undefined
): Promise<string> {
  const res = await fetch(`${cfg.base}/oauth2/token`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: cfg.clientId,
      client_secret: cfg.clientSecret,
    }).toString(),
    signal,
  });
  if (res.status === 401 || res.status === 400) {
    throw new AdapterError("auth", "CrowdStrike rejected the client credentials");
  }
  if (!res.ok) {
    throw new AdapterError("transient", `CrowdStrike token endpoint ${res.status}`);
  }
  const { access_token } = (await res.json()) as { access_token: string };
  return access_token;
}

function fixturePushResult(command: PushCommand): PushResult {
  return {
    outcome: "accepted",
    vendorRecordId: `crowdstrike-fixture:${command.indicatorType}:${command.indicatorValue}`,
  };
}

/** Demo bundle — vendor ties staging IOC to PAN-OS KEV chain (connector_ingest path). */
function fixturePullResult(): AdapterResult {
  const now = new Date().toISOString();
  const claims: NormalizedClaim[] = [
    {
      externalId: "cs_fixture_volt_typhoon_staging",
      indicatorType: "ip",
      indicatorValue: "45.155.205.18",
      claimType: "campaign_association",
      claimSummary:
        "CrowdStrike intel ties this staging IP to Volt Typhoon activity involving CVE-2024-3400 exploitation.",
      sourceConfidence: 0.86,
      observedAt: now,
      assertedAt: now,
      signal: "supporting",
      hints: {
        tags: ["volt-typhoon", "staging"],
        cveLinks: [
          {
            cveId: "CVE-2024-3400",
            relationshipType: "vendor_attributed",
            confidence: 0.84,
            context:
              "Falcon intel bundle links this infrastructure to active PAN-OS GlobalProtect exploitation.",
          },
        ],
      },
    },
  ];
  return { claims, newestObservedAt: now };
}
