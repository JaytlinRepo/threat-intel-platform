import { normalizeCveId } from "./cve-id";
import { mergeEpssScores, mergeNvdRecords } from "./registry";
import type { CveRecord, EpssScore } from "./types";

const NVD_API = "https://services.nvd.nist.gov/rest/json/cves/2.0";
const EPSS_API = "https://api.first.org/data/v1/epss";

interface NvdApiResponse {
  vulnerabilities?: Array<{
    cve?: {
      id?: string;
      descriptions?: Array<{ lang?: string; value?: string }>;
      metrics?: {
        cvssMetricV31?: Array<{
          cvssData?: { baseScore?: number; baseSeverity?: string };
        }>;
      };
      published?: string;
      lastModified?: string;
      weaknesses?: Array<{ description?: Array<{ value?: string }> }>;
    };
  }>;
}

interface EpssApiResponse {
  data?: Array<{ cve?: string; epss?: string; percentile?: string; date?: string }>;
}

function parseNvdRecord(json: NvdApiResponse): CveRecord | null {
  const item = json.vulnerabilities?.[0]?.cve;
  if (!item?.id) return null;
  const desc =
    item.descriptions?.find((d) => d.lang === "en")?.value ??
    item.descriptions?.[0]?.value ??
    "";
  const cvss = item.metrics?.cvssMetricV31?.[0]?.cvssData;
  const cweIds =
    item.weaknesses
      ?.flatMap((w) => w.description?.map((d) => d.value).filter(Boolean) ?? [])
      .filter((v): v is string => Boolean(v)) ?? [];
  return {
    cveId: normalizeCveId(item.id),
    description: desc,
    cvssV3Score: cvss?.baseScore,
    cvssV3Severity: cvss?.baseSeverity,
    publishedAt: item.published,
    lastModifiedAt: item.lastModified,
    cweIds,
  };
}

function parseEpssScore(row: NonNullable<EpssApiResponse["data"]>[number]): EpssScore | null {
  if (!row.cve) return null;
  return {
    cveId: normalizeCveId(row.cve),
    epss: Number(row.epss ?? 0),
    percentile: Number(row.percentile ?? 0),
    scoreDate: row.date ?? new Date().toISOString().slice(0, 10),
  };
}

export async function fetchNvdRecordsForCves(cveIds: string[]): Promise<CveRecord[]> {
  const unique = [...new Set(cveIds.map(normalizeCveId))];
  const records: CveRecord[] = [];
  for (const cveId of unique.slice(0, 40)) {
    try {
      const response = await fetch(`${NVD_API}?cveId=${encodeURIComponent(cveId)}`, {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(20_000),
      });
      if (!response.ok) continue;
      const json = (await response.json()) as NvdApiResponse;
      const record = parseNvdRecord(json);
      if (record) records.push(record);
    } catch {
      // Best-effort
    }
  }
  return records;
}

export async function fetchEpssScoresForCves(cveIds: string[]): Promise<EpssScore[]> {
  const unique = [...new Set(cveIds.map(normalizeCveId))];
  if (unique.length === 0) return [];
  try {
    const params = new URLSearchParams();
    for (const id of unique.slice(0, 100)) params.append("cve", id);
    const response = await fetch(`${EPSS_API}?${params}`, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(20_000),
    });
    if (!response.ok) return [];
    const json = (await response.json()) as EpssApiResponse;
    return (json.data ?? [])
      .map(parseEpssScore)
      .filter((row): row is EpssScore => Boolean(row));
  } catch {
    return [];
  }
}

export async function refreshPlatformReferenceForCves(cveIds: string[]): Promise<{
  nvdCount: number;
  epssCount: number;
}> {
  const [nvd, epss] = await Promise.all([
    fetchNvdRecordsForCves(cveIds),
    fetchEpssScoresForCves(cveIds),
  ]);
  if (nvd.length) mergeNvdRecords(nvd);
  if (epss.length) mergeEpssScores(epss);
  return { nvdCount: nvd.length, epssCount: epss.length };
}
