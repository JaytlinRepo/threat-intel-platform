import { indicatorHost } from "@/lib/special-use-classification";
import type { CorpusMemberRow, PlatformCorpusId } from "./types";
import { CORPUS_SOURCE_URL } from "./types";

function hostFromUrl(value: string): string {
  return value.replace(/^[a-z]+:\/\//i, "").split("/")[0]!.split(":")[0]!.toLowerCase();
}

async function fetchText(
  url: string,
  signal: AbortSignal | undefined,
  fetchImpl: typeof fetch
): Promise<string> {
  const res = await fetchImpl(url, {
    signal: signal ?? AbortSignal.timeout(60_000),
    headers: { Accept: "text/plain, application/json, */*" },
  });
  if (!res.ok) throw new Error(`${url} HTTP ${res.status}`);
  return res.text();
}

async function fetchJson<T>(
  url: string,
  signal: AbortSignal | undefined,
  fetchImpl: typeof fetch
): Promise<T> {
  const res = await fetchImpl(url, {
    signal: signal ?? AbortSignal.timeout(60_000),
    headers: { Accept: "application/json" },
  });
  if (!res.ok) throw new Error(`${url} HTTP ${res.status}`);
  return (await res.json()) as T;
}

export async function downloadCorpusMembers(
  corpusId: PlatformCorpusId,
  signal?: AbortSignal,
  fetchImpl: typeof fetch = fetch
): Promise<CorpusMemberRow[]> {
  const url = CORPUS_SOURCE_URL[corpusId];
  switch (corpusId) {
    case "feodo": {
      const rows = await fetchJson<
        Array<{ ip_address?: string; first_seen?: string; malware?: string }>
      >(url, signal, fetchImpl);
      const members: CorpusMemberRow[] = [];
      for (const row of rows) {
        if (!row.ip_address) continue;
        members.push({
          valueKind: "ip",
          value: row.ip_address.trim(),
          firstSeen: row.first_seen ? new Date(row.first_seen) : null,
          metadata: row.malware ? { malware: row.malware } : null,
        });
      }
      return members;
    }
    case "urlhaus": {
      const text = await fetchText(url, signal, fetchImpl);
      const members: CorpusMemberRow[] = [];
      const seenHosts = new Set<string>();
      for (const raw of text.split(/\r?\n/)) {
        const line = raw.trim();
        if (!line || line.startsWith("#")) continue;
        const value = line.toLowerCase();
        members.push({ valueKind: "url", value });
        const host = hostFromUrl(value);
        if (host && !seenHosts.has(host)) {
          seenHosts.add(host);
          members.push({ valueKind: "domain", value: host });
        }
      }
      return members;
    }
    case "malwarebazaar": {
      const text = await fetchText(url, signal, fetchImpl);
      const members: CorpusMemberRow[] = [];
      for (const raw of text.split(/\r?\n/)) {
        const line = raw.trim();
        if (!line || line.startsWith("#")) continue;
        const hash = line.split(",")[0]!.replace(/"/g, "").toLowerCase();
        if (!/^[a-f0-9]{64}$/.test(hash)) continue;
        members.push({ valueKind: "hash_sha256", value: hash });
      }
      return members;
    }
    case "threatfox": {
      // Export shape: { "<id>": [ { ioc_value, ioc_type, ... }, ... ], ... }
      type ThreatFoxRow = {
        ioc?: string;
        ioc_value?: string;
        ioc_type?: string;
        first_seen_utc?: string;
        malware?: string;
        confidence_level?: number;
      };
      const payload = await fetchJson<Record<string, ThreatFoxRow | ThreatFoxRow[]>>(
        url,
        signal,
        fetchImpl
      );
      const members: CorpusMemberRow[] = [];
      for (const entry of Object.values(payload)) {
        const rows = Array.isArray(entry) ? entry : [entry];
        for (const row of rows) {
          const ioc = (row.ioc_value ?? row.ioc)?.trim();
          if (!ioc) continue;
          const type = (row.ioc_type ?? "").toLowerCase();
          let valueKind: string | null = null;
          let value = ioc;
          if (type.startsWith("ip")) {
            valueKind = "ip";
            value = ioc.split(":")[0]!;
          } else if (type.includes("domain") || type === "domain") {
            valueKind = "domain";
            value = ioc.toLowerCase();
          } else if (type.includes("url")) {
            valueKind = "url";
            value = ioc.toLowerCase();
          } else if (type.includes("sha256")) {
            valueKind = "hash_sha256";
            value = ioc.toLowerCase();
          } else if (type.includes("md5")) {
            valueKind = "hash_md5";
            value = ioc.toLowerCase();
          }
          if (!valueKind) continue;
          members.push({
            valueKind,
            value,
            firstSeen: row.first_seen_utc ? new Date(row.first_seen_utc) : null,
            metadata: {
              ...(row.malware ? { malware: row.malware } : {}),
              ...(typeof row.confidence_level === "number"
                ? { confidence: row.confidence_level }
                : {}),
            },
          });
        }
      }
      return members;
    }
    case "openphish": {
      const text = await fetchText(url, signal, fetchImpl);
      const members: CorpusMemberRow[] = [];
      const seenHosts = new Set<string>();
      for (const line of text.split("\n")) {
        const urlLine = line.trim().toLowerCase();
        if (!urlLine || urlLine.startsWith("#")) continue;
        members.push({ valueKind: "url", value: urlLine });
        const host = indicatorHost("url", urlLine);
        if (host && !seenHosts.has(host)) {
          seenHosts.add(host);
          members.push({ valueKind: "domain", value: host });
        }
      }
      return members;
    }
    case "tor_exit": {
      const text = await fetchText(url, signal, fetchImpl);
      const members: CorpusMemberRow[] = [];
      for (const raw of text.split(/\r?\n/)) {
        const line = raw.trim();
        if (!line || line.startsWith("#")) continue;
        members.push({ valueKind: "ip", value: line });
      }
      return members;
    }
    default: {
      const _exhaustive: never = corpusId;
      throw new Error(`Unknown corpus ${_exhaustive}`);
    }
  }
}
