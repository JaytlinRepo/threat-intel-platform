/**
 * Seed company-dev VendorEnrichmentCache with ~100 real VirusTotal pulls
 * spanning clean → high malice. Writes only the shared public enrichment
 * library (no tenant indicators).
 *
 * Usage:
 *   set -a && eval "$(node scripts/load-env-file.mjs .env.company.dev.local)" && set +a
 *   npx tsx scripts/seed-vt-vendor-cache-dev.ts
 *
 *   TARGET=100 DELAY_MS=2000 npx tsx scripts/seed-vt-vendor-cache-dev.ts
 */
import { AdapterError } from "@/lib/connectors/types";
import {
  fetchVirusTotalEnrichment,
  indicatorTypeForValue,
  type VirusTotalEnrichmentBundle,
} from "@/lib/connectors/virustotal-enrichment";
import { vendorCacheExpiresAt } from "@/lib/enrichment/cache";
import { prisma } from "@/lib/db/client";
import { normalizeIndicatorValue } from "@/lib/indicator-normalize";
import { upsertVendorEnrichmentCache } from "@/lib/persistence/repositories/vendor-cache";
import { REF } from "@/lib/reference-iocs";
import type { IndicatorType } from "@/lib/types";

const TARGET = Math.max(1, Number(process.env.TARGET ?? 100));
const DELAY_MS = Math.max(0, Number(process.env.DELAY_MS ?? 2000));
const CACHE_KEY = "full";
const USER_AGENT = "IntellescopeDev/1.0 (+vendor-cache-seed)";

type MaliceTier = "clean" | "low" | "medium" | "high";

interface Candidate {
  value: string;
  source: string;
  /** Prefer these when filling a specific thin tier. */
  preferTier?: MaliceTier[];
}

interface Classified {
  type: IndicatorType;
  value: string;
  source: string;
  malicious: number;
  suspicious: number;
  harmless: number;
  tier: MaliceTier;
  bundle: VirusTotalEnrichmentBundle;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function maliceTier(malicious: number): MaliceTier {
  if (malicious <= 0) return "clean";
  if (malicious <= 4) return "low";
  if (malicious <= 14) return "medium";
  return "high";
}

function uniqueCandidates(rows: Candidate[]): Candidate[] {
  const seen = new Set<string>();
  const out: Candidate[] = [];
  for (const row of rows) {
    const value = row.value.trim();
    if (!value) continue;
    const key = value.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ ...row, value });
  }
  return out;
}

function curatedCandidates(): Candidate[] {
  const benign = [
    REF.falsePositiveDns,
    "1.1.1.1",
    "9.9.9.9",
    "8.8.4.4",
    "208.67.222.222",
    "208.67.220.220",
    "76.76.2.0",
    "94.140.14.14",
    "185.228.168.9",
    "google.com",
    "cloudflare.com",
    "microsoft.com",
    "apple.com",
    "amazon.com",
    "github.com",
    "wikipedia.org",
    "reddit.com",
    "stackoverflow.com",
    "npmjs.com",
    "ubuntu.com",
    "debian.org",
    "ietf.org",
    "example.com",
    "example.org",
    "login.microsoftonline.com",
    "outlook.office.com",
    "accounts.google.com",
    "cdn.jsdelivr.net",
    "fonts.googleapis.com",
    "ajax.googleapis.com",
  ];
  const mid = [
    REF.apt29C2,
    REF.censysScanner,
    REF.fin7SmishGateway,
    REF.voltStaging,
    REF.pdfLureUrl,
    REF.pdfLureDomain,
    REF.eicarSha256,
    "64.62.197.1",
    "66.240.236.119",
    "162.142.125.0",
    "167.94.138.0",
    "35.203.210.0",
    "198.108.66.0",
    "45.33.32.156",
    "shodan.io",
    "censys.io",
  ];
  return [
    ...benign.map((value) => ({
      value,
      source: "curated-benign",
      preferTier: ["clean", "low"] as MaliceTier[],
    })),
    ...mid.map((value) => ({
      value,
      source: "curated-mid",
      preferTier: ["low", "medium", "high"] as MaliceTier[],
    })),
  ];
}

async function fetchFeodo(): Promise<Candidate[]> {
  const res = await fetch("https://feodotracker.abuse.ch/downloads/ipblocklist.json", {
    headers: { "user-agent": USER_AGENT, accept: "application/json" },
  });
  if (!res.ok) return [];
  const rows = (await res.json()) as Array<{ ip_address?: string }>;
  return rows
    .map((row) => row.ip_address)
    .filter((ip): ip is string => Boolean(ip))
    .map((value) => ({
      value,
      source: "feodo",
      preferTier: ["medium", "high"] as MaliceTier[],
    }));
}

async function fetchUrlhausHosts(limit: number): Promise<Candidate[]> {
  const res = await fetch("https://urlhaus.abuse.ch/downloads/csv_recent/", {
    headers: { "user-agent": USER_AGENT, accept: "text/csv" },
  });
  if (!res.ok) return [];
  const text = await res.text();
  const out: Candidate[] = [];
  const seenHosts = new Set<string>();
  for (const line of text.split("\n")) {
    if (!line || line.startsWith("#")) continue;
    const match = line.match(/,"(https?:\/\/[^"]+)",/);
    const url = match?.[1];
    if (!url) continue;
    try {
      const host = new URL(url).hostname.toLowerCase();
      if (seenHosts.has(host)) continue;
      seenHosts.add(host);
      out.push({
        value: host,
        source: "urlhaus-host",
        preferTier: ["low", "medium", "high"],
      });
      // Keep a modest sample of full URLs for URL-type coverage.
      if (out.filter((c) => c.source === "urlhaus-url").length < 25) {
        out.push({
          value: url,
          source: "urlhaus-url",
          preferTier: ["low", "medium", "high"],
        });
      }
    } catch {
      /* skip */
    }
    if (out.length >= limit) break;
  }
  return out;
}

async function fetchMalwareBazaar(limit: number): Promise<Candidate[]> {
  const res = await fetch("https://bazaar.abuse.ch/export/txt/sha256/recent/", {
    headers: { "user-agent": USER_AGENT, accept: "text/plain" },
  });
  if (!res.ok) return [];
  const text = await res.text();
  const out: Candidate[] = [];
  for (const line of text.split("\n")) {
    const hash = line.trim().toLowerCase();
    if (!/^[a-f0-9]{64}$/.test(hash)) continue;
    out.push({
      value: hash,
      source: "malwarebazaar",
      preferTier: ["high", "medium"],
    });
    if (out.length >= limit) break;
  }
  return out;
}

async function collectCandidates(): Promise<Candidate[]> {
  const [feodo, urlhaus, hashes] = await Promise.all([
    fetchFeodo(),
    fetchUrlhausHosts(120),
    fetchMalwareBazaar(90),
  ]);
  // Probe order: curated → hashes (high) → feodo → urlhaus hosts.
  return uniqueCandidates([...curatedCandidates(), ...hashes, ...feodo, ...urlhaus]);
}

function tierCounts(rows: Classified[]): Record<MaliceTier, number> {
  const counts: Record<MaliceTier, number> = { clean: 0, low: 0, medium: 0, high: 0 };
  for (const row of rows) counts[row.tier] += 1;
  return counts;
}

function selectAssortment(classified: Classified[], target: number): Classified[] {
  const buckets: Record<MaliceTier, Classified[]> = {
    clean: [],
    low: [],
    medium: [],
    high: [],
  };
  for (const row of classified) buckets[row.tier].push(row);

  const perTier = Math.floor(target / 4);
  const remainder = target - perTier * 4;
  const quotas: Record<MaliceTier, number> = {
    clean: perTier,
    low: perTier,
    medium: perTier + (remainder > 0 ? 1 : 0),
    high: perTier + (remainder > 1 ? 1 : 0),
  };

  const picked: Classified[] = [];
  for (const tier of ["clean", "low", "medium", "high"] as const) {
    picked.push(...buckets[tier].slice(0, quotas[tier]));
  }

  if (picked.length < target) {
    const pickedKeys = new Set(picked.map((r) => `${r.type}:${r.value}`));
    for (const row of classified) {
      if (picked.length >= target) break;
      const key = `${row.type}:${row.value}`;
      if (pickedKeys.has(key)) continue;
      picked.push(row);
      pickedKeys.add(key);
    }
  }
  return picked.slice(0, target);
}

function thinTiers(classified: Classified[], target: number): Set<MaliceTier> {
  const need = Math.ceil(target / 4);
  const counts = tierCounts(classified);
  const thin = new Set<MaliceTier>();
  for (const tier of ["clean", "low", "medium", "high"] as const) {
    if (counts[tier] < need) thin.add(tier);
  }
  return thin;
}

async function classifyOnVirusTotal(
  candidate: Candidate,
  apiKey: string
): Promise<Classified | null> {
  const type = indicatorTypeForValue(candidate.value);
  const value = normalizeIndicatorValue(type, candidate.value);
  try {
    const bundle = await fetchVirusTotalEnrichment(value, {
      apiKey,
      enrichmentDepth: "full",
    });
    const reputation = bundle.claims.find((c) => c.claimType === "reputation_assertion");
    if (!reputation) return null;
    const match = reputation.claimSummary.match(
      /(\d+)\s+malicious\s*·\s*(\d+)\s+suspicious\s*·\s*(\d+)\s+harmless/
    );
    const malicious = Number(match?.[1] ?? 0);
    const suspicious = Number(match?.[2] ?? 0);
    const harmless = Number(match?.[3] ?? 0);
    return {
      type,
      value,
      source: candidate.source,
      malicious,
      suspicious,
      harmless,
      tier: maliceTier(malicious),
      bundle,
    };
  } catch (error) {
    if (error instanceof AdapterError && error.kind === "rate_limit") {
      throw error;
    }
    const message = error instanceof Error ? error.message : String(error);
    console.warn(`skip ${value}: ${message}`);
    return null;
  }
}

async function writeClassified(row: Classified): Promise<void> {
  await upsertVendorEnrichmentCache({
    kind: "virustotal",
    indicatorType: row.type,
    indicatorValue: row.value,
    cacheKey: CACHE_KEY,
    claims: row.bundle.claims,
    quotaUsedPct: row.bundle.quotaUsedPct,
    expiresAt: vendorCacheExpiresAt(row.bundle.claims),
    lastFetchedByTenantId: "tenant_acme_prod",
  });
}

async function main() {
  const apiKey = process.env.VIRUSTOTAL_API_KEY?.trim();
  if (!apiKey) {
    console.error("VIRUSTOTAL_API_KEY is required");
    process.exit(1);
  }
  if (!process.env.DATABASE_URL?.trim()) {
    console.error("DATABASE_URL is required (company-dev)");
    process.exit(1);
  }

  console.log(`Collecting candidates (target ${TARGET})…`);
  const candidates = await collectCandidates();
  console.log(`  ${candidates.length} unique candidates (hashes first after curated)`);
  console.log(`Looking up on VirusTotal (delay ${DELAY_MS}ms)…`);

  const classified: Classified[] = [];
  const needPerTier = Math.ceil(TARGET / 4);
  let written = 0;

  for (let i = 0; i < candidates.length; i++) {
    const candidate = candidates[i]!;
    const thin = thinTiers(classified, TARGET);
    if (thin.size === 0) {
      console.log("All tiers filled — stopping probe");
      break;
    }
    // Skip candidates that can't help thin tiers once we already have extras elsewhere.
    if (
      candidate.preferTier &&
      candidate.preferTier.length > 0 &&
      !candidate.preferTier.some((t) => thin.has(t)) &&
      classified.length > needPerTier
    ) {
      continue;
    }

    process.stdout.write(
      `  [${classified.length} kept · ${i + 1}/${candidates.length}] ${candidate.value.slice(0, 56)}… `
    );
    const row = await classifyOnVirusTotal(candidate, apiKey);
    if (row) {
      classified.push(row);
      await writeClassified(row);
      written += 1;
      console.log(`${row.tier} (mal=${row.malicious})`);
    } else {
      console.log("miss");
    }

    const selectedSoFar = selectAssortment(classified, TARGET);
    const counts = tierCounts(classified);
    if (
      selectedSoFar.length >= TARGET &&
      counts.clean >= Math.min(15, needPerTier) &&
      counts.high >= Math.min(15, needPerTier)
    ) {
      console.log("Target assortment reached — stopping probe");
      console.log("  classified:", counts);
      break;
    }

    if (DELAY_MS > 0) await sleep(DELAY_MS);
  }

  const selected = selectAssortment(classified, TARGET);
  console.log(`Selected ${selected.length}:`, tierCounts(selected));

  const now = new Date();
  const cached = await prisma.vendorEnrichmentCache.count({
    where: { kind: "virustotal", cacheKey: CACHE_KEY, expiresAt: { gt: now } },
  });
  console.log(`Done. Persisted ${written} successful pulls. Live VT full-cache rows: ${cached}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
