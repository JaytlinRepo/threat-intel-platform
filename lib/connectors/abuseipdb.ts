// AbuseIPDB adapter — IP reputation via API v2 check endpoint (verbose).
// Docs: https://docs.abuseipdb.com/
//
import type {
  Adapter,
  AdapterContext,
  AdapterResult,
  NormalizedClaim,
} from "./types";
import { AdapterError } from "./types";
import { createVendorCacheStatusTracker, withVendorEnrichmentCache } from "../enrichment/cache";
import {
  abuseipdbCategoryName,
  abuseipdbCategoryNames,
} from "./abuseipdb-categories";
import type { AbuseIPDBCheckData } from "./abuseipdb-types";
import { classifyAbuseIPDBActivity } from "./abuseipdb-activity";

const ABUSEIPDB_BASE = "https://api.abuseipdb.com/api/v2";
const MAX_REPORT_CLAIMS = 10;

interface AbuseIPDBConfig {
  apiKey?: string;
  watchlistIps?: string[];
  /** Report window in days (1–365). Default 90 for enrichment. */
  maxAgeInDays?: number;
}

interface AbuseIPDBCheckResponse {
  data: AbuseIPDBCheckData;
}

export const abuseipdbAdapter: Adapter = {
  descriptor: {
    kind: "abuseipdb",
    vendor: "AbuseIPDB",
    displayName: "AbuseIPDB",
    defaultPollIntervalMinutes: 60,
    authFields: [
      {
        key: "apiKey",
        label: "API key",
        kind: "secret",
        helper:
          "API key from https://www.abuseipdb.com/account/api — free tier includes 1,000 checks/day.",
      },
    ],
  },

  async pull(ctx: AdapterContext): Promise<AdapterResult> {
    const config = ctx.config as AbuseIPDBConfig;
    const ips = resolvePullTargets(config, ctx);

    if (!config.apiKey?.trim()) {
      return fixtureResult();
    }

    if (ips.length === 0) {
      return { claims: [], newestObservedAt: undefined };
    }

    const http = ctx.fetch ?? fetch;
    // Default to the AbuseIPDB /check hard maximum (365d). Recency decay in the
    // scorer weights each returned report by its true age, so a wide fetch window
    // captures the last year of history without over-crediting stale reports.
    const maxAgeInDays = config.maxAgeInDays ?? 365;
    const claims: NormalizedClaim[] = [];
    let newest = 0;
    const cacheStatus = createVendorCacheStatusTracker();

    for (const ip of ips) {
      if (ctx.signal?.aborted) {
        throw new AdapterError("transient", "pull cancelled by caller");
      }

      const pullConfig = { maxAgeInDays, verbose: true };

      const cached = await withVendorEnrichmentCache({
        lastFetchedByTenantId: ctx.tenantId,
        kind: "abuseipdb",
        indicatorType: "ip",
        indicatorValue: ip,
        pullConfig,
        bypassCache: ctx.bypassVendorCache,
        fetch: async () => {
          const result = await checkIp(ip, config.apiKey!.trim(), maxAgeInDays, http, ctx.signal);
          return { claims: result.claims };
        },
      });

      cacheStatus.record(cached);
      for (const claim of cached.claims) {
        claims.push(claim);
        const t = new Date(claim.observedAt).getTime();
        if (t > newest) newest = t;
      }
    }

    return {
      claims,
      newestObservedAt: newest ? new Date(newest).toISOString() : undefined,
      ...cacheStatus.result(),
    };
  },
};

function resolvePullTargets(config: AbuseIPDBConfig, ctx: AdapterContext): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of [
    ...(config.watchlistIps ?? []),
    ...(ctx.inventoryIndicators?.map((i) => i.value) ?? []),
  ]) {
    const value = raw.trim();
    if (!value) continue;
    const key = value.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(value);
  }
  return out;
}

async function checkIp(
  ip: string,
  apiKey: string,
  maxAgeInDays: number,
  http: typeof fetch,
  signal: AbortSignal | undefined
): Promise<{ claims: NormalizedClaim[] }> {
  const url = new URL(`${ABUSEIPDB_BASE}/check`);
  url.searchParams.set("ipAddress", ip);
  url.searchParams.set("maxAgeInDays", String(maxAgeInDays));
  url.searchParams.set("verbose", "");

  const res = await http(url.toString(), {
    headers: {
      Accept: "application/json",
      Key: apiKey,
    },
    signal,
  });

  await throwForAbuseIPDBStatus(res);

  const body = (await res.json()) as AbuseIPDBCheckResponse;
  const data = body.data;
  if (!data?.ipAddress) return { claims: [] };

  return { claims: claimsFromCheck(data, maxAgeInDays) };
}

function aggregateCategories(
  reports: NonNullable<AbuseIPDBCheckData["reports"]>
): Array<{ id: number; name: string; count: number }> {
  const counts = new Map<number, number>();
  for (const report of reports) {
    for (const id of report.categories ?? []) {
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .map(([id, count]) => ({ id, name: abuseipdbCategoryName(id), count }))
    .sort((a, b) => b.count - a.count);
}

function buildAbuseIPDBContext(
  data: AbuseIPDBCheckData,
  maxAgeInDays: number
): import("./abuseipdb-types").AbuseIPDBIndicatorContext {
  const reports = (data.reports ?? []).slice(0, MAX_REPORT_CLAIMS).map((r) => ({
    reportedAt: new Date(r.reportedAt).toISOString(),
    comment: r.comment?.trim() ?? "",
    categoryIds: r.categories ?? [],
    categoryNames: abuseipdbCategoryNames(r.categories ?? []),
    reporterCountryCode: r.reporterCountryCode,
  }));

  const categorySummary = aggregateCategories(data.reports ?? []);

  return {
    abuseConfidenceScore: data.abuseConfidenceScore ?? 0,
    totalReports: data.totalReports ?? 0,
    numDistinctUsers: data.numDistinctUsers,
    maxAgeInDays,
    lastReportedAt: data.lastReportedAt
      ? new Date(data.lastReportedAt).toISOString()
      : undefined,
    countryCode: data.countryCode,
    countryName: data.countryName,
    usageType: data.usageType,
    isp: data.isp,
    domain: data.domain,
    isWhitelisted: data.isWhitelisted,
    isTor: data.isTor,
    hostnames: data.hostnames?.length ? data.hostnames : undefined,
    categorySummary,
    reports,
    activityProfile: classifyAbuseIPDBActivity(reports, categorySummary) ?? undefined,
  };
}

function claimsFromCheck(data: AbuseIPDBCheckData, maxAgeInDays: number): NormalizedClaim[] {
  const score = data.abuseConfidenceScore ?? 0;
  const reportCount = data.totalReports ?? 0;
  const observedAt = data.lastReportedAt
    ? new Date(data.lastReportedAt).toISOString()
    : new Date().toISOString();
  const assertedAt = new Date().toISOString();
  const context = buildAbuseIPDBContext(data, maxAgeInDays);

  const summaryParts = [
    `AbuseIPDB: ${score}% abuse confidence`,
    reportCount > 0
      ? `${reportCount} report${reportCount === 1 ? "" : "s"} (${maxAgeInDays}d)`
      : "no reports",
  ];
  if (data.countryCode) summaryParts.push(data.countryCode);
  if (data.usageType) summaryParts.push(data.usageType);
  if (data.isp) summaryParts.push(data.isp);
  if (context.activityProfile) summaryParts.push(context.activityProfile.summary);

  const tags: string[] = [];
  if (data.usageType) tags.push(data.usageType.toLowerCase().replace(/[^a-z0-9]+/g, "-"));
  if (data.isWhitelisted) tags.push("whitelisted");
  if (data.isTor) tags.push("tor-exit");
  for (const row of context.categorySummary.slice(0, 5)) {
    tags.push(row.name.toLowerCase().replace(/[^a-z0-9]+/g, "-"));
  }
  const activityProfile = context.activityProfile;
  if (activityProfile) {
    for (const activity of activityProfile.activities.slice(0, 3)) {
      tags.push(activity.type.replace(/_/g, "-"));
    }
    if (activityProfile.disposition !== "unknown") {
      tags.push(`attempts-${activityProfile.disposition}`);
    }
  }

  let signal: NormalizedClaim["signal"] = "neutral";
  if (data.isWhitelisted) signal = "contradicting";
  else if (score >= 25) signal = "supporting";
  // NOTE: score === 0 with no reports is the ABSENCE of abuse reports, not an
  // affirmative "we looked and it's clean" verdict. Only `isWhitelisted` is an
  // affirmative clean stance from AbuseIPDB. Emitting `contradicting` here made a
  // no-reports IP look like a detection-grade benign verdict, which tripped the
  // benign-consensus collapse and buried real minority detections from other
  // vendors (e.g. a genuine 10/91 VirusTotal hit). Keep it `neutral` (context,
  // not a verdict) so absence-of-data never floors an otherwise-flagged score.

  // A no-report observation is still a meaningful, high-confidence datapoint about
  // what AbuseIPDB knows — preserve the elevated source confidence even though the
  // signal is neutral rather than contradicting.
  const isNoReportObservation = score === 0 && reportCount === 0 && !data.isWhitelisted;

  const claims: NormalizedClaim[] = [
    {
      externalId: `abuseipdb:${data.ipAddress}:reputation:${observedAt.slice(0, 10)}`,
      indicatorType: "ip",
      indicatorValue: data.ipAddress,
      claimType: "reputation_assertion",
      claimSummary: summaryParts.join(" · "),
      sourceConfidence: isNoReportObservation ? 0.82 : Math.min(1, Math.max(0, score / 100)),
      observedAt,
      assertedAt,
      signal,
      hints: { tags, abuseipdb: context },
    },
  ];

  const networkParts: string[] = [];
  if (data.countryName || data.countryCode) {
    networkParts.push([data.countryName, data.countryCode].filter(Boolean).join(" "));
  }
  if (data.usageType) networkParts.push(data.usageType);
  if (data.isp) networkParts.push(data.isp);
  if (data.domain) networkParts.push(`PTR ${data.domain}`);
  if (data.hostnames?.length) networkParts.push(`hostnames: ${data.hostnames.join(", ")}`);
  if (data.numDistinctUsers != null) {
    networkParts.push(
      `${data.numDistinctUsers} distinct reporter${data.numDistinctUsers === 1 ? "" : "s"} (${maxAgeInDays}d)`
    );
  }
  if (data.isTor) networkParts.push("Tor exit");
  if (data.isWhitelisted) networkParts.push("whitelisted");
  if (context.categorySummary.length > 0) {
    const top = context.categorySummary
      .slice(0, 6)
      .map((c) => `${c.name} (${c.count})`)
      .join(", ");
    networkParts.push(`categories: ${top}`);
  }

  if (networkParts.length > 0) {
    claims.push({
      externalId: `abuseipdb:${data.ipAddress}:network:${observedAt.slice(0, 10)}`,
      indicatorType: "ip",
      indicatorValue: data.ipAddress,
      claimType: "network_telemetry",
      claimSummary: `AbuseIPDB network: ${networkParts.join(" · ")}`,
      sourceConfidence: 0.85,
      observedAt,
      assertedAt,
      signal: "neutral",
      hints: { abuseipdb: context },
    });
  }

  for (const [index, report] of context.reports.entries()) {
    const reportDate = report.reportedAt.slice(0, 10);
    const categoryLabel =
      report.categoryNames.length > 0 ? report.categoryNames.join(", ") : "uncategorized";
    const comment = report.comment
      ? report.comment.length > 280
        ? `${report.comment.slice(0, 277)}…`
        : report.comment
      : "";
    const reporter = report.reporterCountryCode ? ` · reporter ${report.reporterCountryCode}` : "";
    const summary = comment
      ? `AbuseIPDB report: ${categoryLabel}${reporter} — ${comment}`
      : `AbuseIPDB report: ${categoryLabel}${reporter}`;

    claims.push({
      externalId: `abuseipdb:${data.ipAddress}:report:${reportDate}:${index}`,
      indicatorType: "ip",
      indicatorValue: data.ipAddress,
      claimType: "human_analyst_assertion",
      claimSummary: summary,
      sourceConfidence: 0.7,
      observedAt: report.reportedAt,
      assertedAt,
      signal: "supporting",
      hints: { abuseipdb: context },
    });
  }

  return claims;
}

async function throwForAbuseIPDBStatus(res: Response): Promise<void> {
  if (res.ok) return;
  let detail: string | undefined;
  try {
    const body = (await res.json()) as { errors?: Array<{ detail?: string }> };
    detail = body.errors?.[0]?.detail;
  } catch {
    /* ignore */
  }
  const msg = detail ?? res.statusText ?? `HTTP ${res.status}`;
  if (res.status === 429) throw new AdapterError("transient", `AbuseIPDB rate limit: ${msg}`);
  throw new AdapterError("permanent", msg);
}

function fixtureResult(): AdapterResult {
  const now = new Date().toISOString();
  const fixtureData: AbuseIPDBCheckData = {
    ipAddress: "185.220.101.42",
    abuseConfidenceScore: 12,
    totalReports: 3,
    numDistinctUsers: 2,
    lastReportedAt: now,
    countryCode: "DE",
    countryName: "Germany",
    usageType: "Fixed Line ISP",
    isp: "Example ISP",
    domain: "tor-exit.example.net",
    isTor: true,
    reports: [
      {
        reportedAt: now,
        comment: "SSH brute force attempts observed.",
        categories: [18, 22],
        reporterCountryCode: "US",
      },
    ],
  };
  return {
    claims: claimsFromCheck(fixtureData, 90),
    newestObservedAt: now,
  };
}
