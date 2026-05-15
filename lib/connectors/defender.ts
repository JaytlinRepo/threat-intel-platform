// Microsoft Defender XDR push adapter — the first outbound (push) adapter,
// proving the contract works for the platform → vendor direction. When the
// platform decides 'block this indicator,' this adapter turns that into a
// Custom Indicator entry in the customer's Defender tenant.
//
// API ref: POST https://api.security.microsoft.com/api/indicators
// Auth: Azure AD OAuth2 client-credentials (tenant-scoped). Real code caches
// the bearer token until expiry; this adapter exchanges on each call for
// simplicity in the prototype.
//
// PushAction → Defender action mapping:
//   block   → BlockAndRemediate (severity High)
//   monitor → Audit             (severity Informational)
//   alert   → Warn              (severity Medium)
//   clear   → DELETE the previously-pushed indicator by vendorRecordId
//
// Defender's Custom Indicators API only accepts: FileSha1, FileSha256,
// IpAddress, DomainName, Url. We drop other indicator types with a
// 'rejected' outcome so the caller knows.

import type {
  Adapter,
  AdapterContext,
  AdapterResult,
  PushCommand,
  PushResult,
} from "./types";
import { AdapterError } from "./types";
import type { IndicatorType } from "../types";

const DEFENDER_BASE = "https://api.security.microsoft.com";
// Microsoft's Graph login endpoint for the tenant's OAuth2 token exchange.
const LOGIN_BASE = "https://login.microsoftonline.com";

interface DefenderConfig {
  /** Azure AD tenant ID — per-customer; controls which Defender tenant the
   *  push hits. Plain text, not a secret. */
  tenantId?: string;
  clientId?: string;
  clientSecret?: string;
}

type DefenderIndicatorType = "FileSha1" | "FileSha256" | "IpAddress" | "DomainName" | "Url";

const TYPE_MAP: Partial<Record<IndicatorType, DefenderIndicatorType>> = {
  ip: "IpAddress",
  domain: "DomainName",
  url: "Url",
  hash_sha256: "FileSha256",
  // FileSha1 not in our IndicatorType union; left out intentionally.
  // hash_md5 unsupported by Defender Custom Indicators.
};

interface DefenderActionMapping {
  action: "BlockAndRemediate" | "Audit" | "Warn";
  severity: "High" | "Medium" | "Low" | "Informational";
}

const ACTION_MAP: Partial<Record<PushCommand["action"], DefenderActionMapping>> = {
  block: { action: "BlockAndRemediate", severity: "High" },
  monitor: { action: "Audit", severity: "Informational" },
  alert: { action: "Warn", severity: "Medium" },
  // "clear" is handled as a DELETE on the prior vendor record — see push().
};

export const defenderAdapter: Adapter = {
  descriptor: {
    kind: "defender_xdr",
    vendor: "Microsoft",
    displayName: "Microsoft Defender XDR",
    defaultPollIntervalMinutes: 30,
    authFields: [
      {
        key: "tenantId",
        label: "Azure AD tenant ID",
        kind: "text",
        helper: "The GUID identifying your Microsoft 365 tenant.",
      },
      {
        key: "clientId",
        label: "App registration client ID",
        kind: "text",
        helper: "Application (client) ID of the Azure AD app with Ti.ReadWrite.All.",
      },
      {
        key: "clientSecret",
        label: "Client secret",
        kind: "secret",
      },
    ],
  },

  // Defender doesn't surface a pull-style indicator feed under the same
  // permission scope; alerts + incidents come via a separate API not modelled
  // here yet. The Adapter contract requires pull(), so we no-op with an
  // empty result. Production adds the alerts pull as a second permission.
  async pull(): Promise<AdapterResult> {
    return { claims: [] };
  },

  async push(ctx: AdapterContext, command: PushCommand): Promise<PushResult> {
    const cfg = ctx.config as DefenderConfig;
    if (!cfg.tenantId || !cfg.clientId || !cfg.clientSecret) {
      return fixturePushResult(command);
    }

    // clear → DELETE the previously-pushed indicator. Validate the caller
    // supplied the prior vendorRecordId BEFORE spending a token exchange on
    // a request we're going to reject.
    if (command.action === "clear" && !command.priorVendorRecordId) {
      return {
        outcome: "rejected",
        errorMessage:
          "Defender clear requires priorVendorRecordId — the id returned from the original push.",
      };
    }

    const token = await exchangeToken(
      { tenantId: cfg.tenantId, clientId: cfg.clientId, clientSecret: cfg.clientSecret },
      ctx.signal
    );

    if (command.action === "clear") {
      // Already validated above that priorVendorRecordId is present.
      const priorId = command.priorVendorRecordId!;
      const delRes = await fetch(
        `${DEFENDER_BASE}/api/indicators/${encodeURIComponent(priorId)}`,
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
        throw new AdapterError("auth", "Defender rejected the bearer token");
      }
      if (!delRes.ok) {
        throw new AdapterError("transient", `Defender DELETE ${delRes.status}`);
      }
      return { outcome: "accepted", vendorRecordId: priorId };
    }

    const defenderType = TYPE_MAP[command.indicatorType];
    if (!defenderType) {
      return {
        outcome: "rejected",
        errorMessage: `Defender Custom Indicators does not support ${command.indicatorType}.`,
      };
    }
    const mapped = ACTION_MAP[command.action];
    if (!mapped) {
      return {
        outcome: "rejected",
        errorMessage: `Unsupported push action: ${command.action}`,
      };
    }

    const res = await fetch(`${DEFENDER_BASE}/api/indicators`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        accept: "application/json",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        indicatorValue: command.indicatorValue,
        indicatorType: defenderType,
        action: mapped.action,
        severity: mapped.severity,
        // Title surfaces in Defender admin UI alongside the indicator. Keep
        // it terse + identifiable so an analyst auditing Defender can trace
        // back to the platform.
        title: `Platform push · ${command.indicatorType.toUpperCase()} · verdict ${Math.round(
          command.verdictScore
        )}`,
        // Recommended action shown to the analyst in Defender when the
        // indicator fires. Not required, but improves traceability.
        description: `Pushed by the platform at verdict score ${Math.round(
          command.verdictScore
        )}.`,
      }),
      signal: ctx.signal,
    });

    if (res.status === 401 || res.status === 403) {
      throw new AdapterError("auth", "Defender rejected the bearer token");
    }
    if (res.status === 409) {
      // Defender returns 409 when the same indicator is already deployed.
      return { outcome: "duplicate" };
    }
    if (res.status === 429) {
      const retry = Number(res.headers.get("retry-after") ?? "60");
      throw new AdapterError("rate_limit", "Defender rate limit", retry);
    }
    if (res.status >= 500) {
      throw new AdapterError("transient", `Defender ${res.status}`);
    }
    if (!res.ok) {
      return {
        outcome: "rejected",
        errorMessage: `Defender ${res.status}`,
      };
    }

    const body = (await res.json()) as { id?: string };
    return {
      outcome: "accepted",
      vendorRecordId: body.id,
    };
  },
};

async function exchangeToken(
  cfg: { tenantId: string; clientId: string; clientSecret: string },
  signal: AbortSignal | undefined
): Promise<string> {
  const res = await fetch(`${LOGIN_BASE}/${cfg.tenantId}/oauth2/v2.0/token`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "client_credentials",
      client_id: cfg.clientId,
      client_secret: cfg.clientSecret,
      scope: "https://api.security.microsoft.com/.default",
    }).toString(),
    signal,
  });
  if (res.status === 401 || res.status === 400) {
    throw new AdapterError("auth", "Azure AD rejected the client credentials");
  }
  if (!res.ok) {
    throw new AdapterError("transient", `Azure AD token endpoint ${res.status}`);
  }
  const { access_token } = (await res.json()) as { access_token: string };
  return access_token;
}

/**
 * Deterministic fixture used when credentials aren't configured. Lets the
 * prototype demonstrate the push pipeline without a live Defender tenant.
 */
function fixturePushResult(command: PushCommand): PushResult {
  return {
    outcome: "accepted",
    vendorRecordId: `defender-fixture:${command.indicatorType}:${command.indicatorValue}`,
  };
}
