import { REF } from "@/lib/reference-iocs";
import type { IndicatorType } from "@/lib/types";
import type { SplunkSearchResult } from "./splunk-indicator-query";

function hoursAgoIso(hours: number): string {
  return new Date(Date.now() - hours * 3_600_000).toISOString();
}

/** Realistic Splunk ES notable-style rows for demo / preview. */
export function splunkFixtureRowsForIndicator(input: {
  type: IndicatorType;
  value: string;
}): Array<Record<string, string>> {
  if (input.value === REF.apt29C2) {
    return [
      {
        _time: hoursAgoIso(2),
        indicator: REF.apt29C2,
        src_ip: "10.20.44.12",
        dest_ip: REF.apt29C2,
        action: "blocked",
        disposition: "blocked",
        count: "14",
        host: "fw-edge-01.acme.corp",
        sourcetype: "notable",
        rule_name: "Threat - APT29 jitter beacon (sigma)",
      },
      {
        _time: hoursAgoIso(5),
        indicator: REF.apt29C2,
        src_ip: "10.20.44.88",
        dest_ip: REF.apt29C2,
        action: "blocked",
        disposition: "blocked",
        count: "6",
        host: "esx-prod-03.acme.corp",
        sourcetype: "notable",
        rule_name: "Threat - APT29 jitter beacon (sigma)",
      },
      {
        _time: hoursAgoIso(18),
        indicator: REF.apt29C2,
        src_ip: "10.20.12.5",
        dest_ip: REF.apt29C2,
        action: "bypassed",
        disposition: "bypassed",
        count: "1",
        host: "proxy-dmz-02.acme.corp",
        sourcetype: "notable",
        rule_name: "Threat - suspicious outbound 443",
        failure_reason: "policy_override",
      },
      {
        _time: hoursAgoIso(26),
        indicator: REF.apt29C2,
        src_ip: "10.20.44.12",
        dest_ip: REF.apt29C2,
        action: "blocked",
        disposition: "blocked",
        count: "3",
        host: "fw-edge-01.acme.corp",
        sourcetype: "notable",
        rule_name: "Threat - C2 over TLS (JA3 match)",
      },
    ];
  }

  if (input.value === REF.nobeliumPhishDomain) {
    return [
      {
        _time: hoursAgoIso(1),
        indicator: REF.nobeliumPhishDomain,
        domain: REF.nobeliumPhishDomain,
        src_ip: "198.51.100.22",
        action: "blocked",
        disposition: "blocked",
        count: "8",
        host: "proxy-web-01.acme.corp",
        sourcetype: "notable",
        rule_name: "Phishing - lookalike login domain",
      },
      {
        _time: hoursAgoIso(9),
        indicator: REF.nobeliumPhishDomain,
        domain: REF.nobeliumPhishDomain,
        src_ip: "10.30.8.44",
        action: "blocked",
        disposition: "blocked",
        count: "2",
        host: "fw-edge-02.acme.corp",
        sourcetype: "notable",
        rule_name: "Phishing - lookalike login domain",
      },
    ];
  }

  if (input.value === "203.0.113.50") {
    return [
      {
        _time: hoursAgoIso(4),
        indicator: "203.0.113.50",
        src_ip: "10.10.2.15",
        dest_ip: "203.0.113.50",
        action: "blocked",
        disposition: "blocked",
        count: "3",
        host: "fw-edge-01.acme.corp",
        sourcetype: "notable",
        rule_name: "Threat - outbound to suspicious IP",
      },
    ];
  }

  return genericSplunkFixtureRows(input);
}

function genericSplunkFixtureRows(input: {
  type: IndicatorType;
  value: string;
}): Array<Record<string, string>> {
  const { type, value } = input;
  const base = {
    indicator: value,
    sourcetype: "notable" as const,
    host: "fw-edge-01.acme.corp",
    rule_name: "Threat - IOC match (demo)",
  };

  if (type === "ip") {
    return [
      {
        ...base,
        _time: hoursAgoIso(3),
        src_ip: "10.20.44.12",
        dest_ip: value,
        action: "blocked",
        disposition: "blocked",
        count: "2",
      },
      {
        ...base,
        _time: hoursAgoIso(11),
        src_ip: "10.30.8.44",
        dest_ip: value,
        action: "blocked",
        disposition: "blocked",
        count: "1",
        host: "fw-edge-02.acme.corp",
      },
    ];
  }

  if (type === "domain" || type === "url") {
    return [
      {
        ...base,
        _time: hoursAgoIso(2),
        domain: type === "domain" ? value : undefined,
        url: type === "url" ? value : undefined,
        src_ip: "198.51.100.22",
        action: "blocked",
        disposition: "blocked",
        count: "4",
        host: "proxy-web-01.acme.corp",
        rule_name: "Phishing - suspicious domain (demo)",
      },
    ].map((row) =>
      Object.fromEntries(Object.entries(row).filter(([, v]) => v !== undefined)) as Record<
        string,
        string
      >
    );
  }

  if (type === "hash_sha256" || type === "hash_md5") {
    return [
      {
        ...base,
        _time: hoursAgoIso(6),
        sha256: value,
        file_hash: value,
        action: "blocked",
        disposition: "blocked",
        count: "1",
        host: "edr-sensor-12.acme.corp",
        rule_name: "Malware - hash match (demo)",
      },
    ];
  }

  return [
    {
      ...base,
      _time: hoursAgoIso(4),
      action: "blocked",
      disposition: "blocked",
      count: "1",
    },
  ];
}

export function splunkFixtureRowsForCustomSpl(): Array<Record<string, string>> {
  return [
    {
      _time: hoursAgoIso(0.5),
      host: "idx-prd-01.acme.corp",
      sourcetype: "notable",
      src_ip: "10.20.44.12",
      dest_ip: "203.0.113.77",
      action: "blocked",
      disposition: "blocked",
      count: "2",
      rule_name: "Threat - custom SPL match (demo)",
    },
    {
      _time: hoursAgoIso(2),
      host: "fw-edge-01.acme.corp",
      sourcetype: "notable",
      src_ip: "10.30.8.44",
      dest_ip: "203.0.113.88",
      action: "blocked",
      disposition: "blocked",
      count: "1",
      rule_name: "Threat - custom SPL match (demo)",
    },
  ];
}

export function splunkFixtureSearchResult(input: {
  splQuery: string;
  indicator?: { type: IndicatorType; value: string };
  maxRows?: number;
}): SplunkSearchResult {
  const rows = input.indicator
    ? splunkFixtureRowsForIndicator(input.indicator)
    : splunkFixtureRowsForCustomSpl();

  const capped = rows.slice(0, input.maxRows ?? rows.length);
  const totalCount = capped.reduce((sum, r) => sum + Number(r.count ?? 1), 0);
  const hasBypass = capped.some((r) => r.action === "bypassed");

  return {
    ok: true,
    fixture: true,
    splQuery: input.splQuery,
    rows: capped,
    rowCount: capped.length,
    message: `${capped.length} result${capped.length === 1 ? "" : "s"} · demo data`,
    encounterCount: totalCount,
    lastObservedAt: capped[0]?._time,
    dispositionOutcome: hasBypass ? "bypassed" : capped.length > 0 ? "blocked" : "no_encounter",
  };
}

/** @deprecated Preview removed — fixtures run on search. Kept for tests. */
export function splunkQueryPreviewRow(input: {
  type: IndicatorType;
  value: string;
  integrationName: string;
}): SplunkSearchResult & { integrationName: string } {
  const base = splunkFixtureSearchResult({
    splQuery: `search index=notable … "${input.value}"`,
    indicator: { type: input.type, value: input.value },
  });
  return {
    ...base,
    integrationName: input.integrationName,
    message: base.rows.length > 0 ? `Sample · ${base.message}` : "Sample · no mock rows for this IOC",
  };
}
