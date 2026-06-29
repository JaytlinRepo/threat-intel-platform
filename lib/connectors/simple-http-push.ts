import type { AdapterContext, PushCommand, PushResult } from "./types";
import { AdapterError } from "./types";

export function hasRequiredConfig(
  config: Record<string, unknown>,
  keys: string[]
): boolean {
  return keys.every((key) => {
    const value = config[key];
    return typeof value === "string" && value.trim().length > 0;
  });
}

export function fixturePushResult(prefix: string, command: PushCommand): PushResult {
  return {
    outcome: "accepted",
    vendorRecordId: `${prefix}:fixture:${command.indicatorType}:${command.indicatorValue}`,
  };
}

export async function postJsonPush(input: {
  ctx: AdapterContext;
  command: PushCommand;
  url: string;
  headers: Record<string, string>;
  body: unknown;
  vendorRecordId?: string;
}): Promise<PushResult> {
  const res = await fetch(input.url, {
    method: "POST",
    headers: {
      accept: "application/json",
      "content-type": "application/json",
      ...input.headers,
    },
    body: JSON.stringify(input.body),
    signal: input.ctx.signal,
  });

  if (res.status === 401 || res.status === 403) {
    throw new AdapterError("auth", `Vendor rejected credentials (${res.status})`);
  }
  if (res.status === 409) {
    return { outcome: "duplicate" };
  }
  if (res.status === 429) {
    const retry = Number(res.headers.get("retry-after") ?? "60");
    throw new AdapterError("rate_limit", "Vendor rate limited", retry);
  }
  if (res.status >= 500) {
    throw new AdapterError("transient", `Vendor returned ${res.status}`);
  }
  if (!res.ok) {
    return {
      outcome: "rejected",
      errorMessage: `Vendor returned ${res.status}`,
    };
  }

  return {
    outcome: "accepted",
    vendorRecordId:
      input.vendorRecordId ??
      `${input.command.indicatorType}:${input.command.indicatorValue}`,
  };
}
