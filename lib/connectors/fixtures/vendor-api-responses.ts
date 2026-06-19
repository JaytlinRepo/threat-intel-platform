// Canonical mock vendor API payloads — shapes match what each adapter consumes.
// Used by contract tests and documentation; not returned on live enrichment
// (orchestrator requires real credentials and mocked fetch in tests only).

/** Fixed timestamp so fixtures and expected claims stay deterministic. */
export const FIXTURE_OBSERVED_AT = "2026-06-01T12:00:00.000Z";

export const FIXTURE_OBSERVED_AT_UNIX = Math.floor(
  new Date(FIXTURE_OBSERVED_AT).getTime() / 1000
);

// ── GreyNoise GET /v3/community/{ip} ────────────────────────────────────────

export interface GreyNoiseCommunityResponse {
  ip: string;
  noise?: boolean;
  riot?: boolean;
  classification?: "benign" | "unknown" | "malicious";
  name?: string;
  link?: string;
  last_seen?: string;
  message?: string;
}

export const greynoiseCommunityResponses = {
  maliciousNoise: {
    ip: "203.0.113.50",
    noise: true,
    riot: false,
    classification: "malicious",
    name: "unknown",
    link: "https://viz.greynoise.io/ip/203.0.113.50",
    last_seen: "2026-06-01",
    message: "Success",
  } satisfies GreyNoiseCommunityResponse,

  riotBenign: {
    ip: "8.8.8.8",
    noise: false,
    riot: true,
    classification: "benign",
    name: "Google",
    link: "https://viz.greynoise.io/riot/8.8.8.8",
    last_seen: "2026-06-01",
    message: "Success",
  } satisfies GreyNoiseCommunityResponse,

  unknownNoise: {
    ip: "104.131.10.5",
    noise: true,
    riot: false,
    classification: "unknown",
    name: "unknown",
    last_seen: "2026-06-01",
    message: "Success",
  } satisfies GreyNoiseCommunityResponse,

  notObserved: {
    ip: "196.188.245.219",
    noise: false,
    riot: false,
    message: "IP not observed scanning the internet or contained in RIOT data set.",
  } satisfies GreyNoiseCommunityResponse,
} as const;

// ── GreyNoise Enterprise GET /v2/noise/context/{ip} (legacy) ───────────────

export interface GreyNoiseContextResponse {
  ip: string;
  seen: boolean;
  classification?: "benign" | "unknown" | "malicious";
  first_seen?: string;
  last_seen?: string;
  actor?: string;
  tags?: string[];
  metadata?: { category?: string };
}

export const greynoiseApiResponses = {
  maliciousWithActor: {
    ip: "203.0.113.50",
    seen: true,
    classification: "malicious",
    first_seen: "2026-05-28T08:00:00.000Z",
    last_seen: FIXTURE_OBSERVED_AT,
    actor: "Gafgyt",
    tags: ["botnet", "scanner"],
    metadata: { category: "activity" },
  } satisfies GreyNoiseContextResponse,

  benignMassScanner: {
    ip: "104.131.10.5",
    seen: true,
    classification: "benign",
    first_seen: "2026-04-01T00:00:00.000Z",
    last_seen: FIXTURE_OBSERVED_AT,
    tags: ["research-scanner"],
    metadata: { category: "mass_scanner" },
  } satisfies GreyNoiseContextResponse,

  unknown: {
    ip: "198.51.100.22",
    seen: true,
    classification: "unknown",
    last_seen: FIXTURE_OBSERVED_AT,
    tags: ["background-noise"],
  } satisfies GreyNoiseContextResponse,

  /** GreyNoise returns seen:false when they have no record — adapter skips. */
  notSeen: {
    ip: "192.0.2.1",
    seen: false,
  } satisfies GreyNoiseContextResponse,
} as const;

// ── VirusTotal GET /api/v3/{entity_type}/{id} ──────────────────────────────

export interface VTEntityResponse {
  data: {
    id: string;
    type: string;
    attributes: {
      last_analysis_date?: number;
      last_analysis_stats?: {
        malicious: number;
        suspicious: number;
        harmless: number;
        undetected: number;
      };
      reputation?: number;
      tags?: string[];
    };
  };
}

export const virustotalApiResponses = {
  ipAddress: {
    data: {
      id: "203.0.113.50",
      type: "ip_address",
      attributes: {
        last_analysis_date: FIXTURE_OBSERVED_AT_UNIX,
        last_analysis_stats: {
          malicious: 12,
          suspicious: 3,
          harmless: 45,
          undetected: 14,
        },
        tags: ["c2", "beacon"],
      },
    },
  } satisfies VTEntityResponse,

  domain: {
    data: {
      id: "update-tenant-prod.net",
      type: "domain",
      attributes: {
        last_analysis_date: FIXTURE_OBSERVED_AT_UNIX,
        last_analysis_stats: {
          malicious: 0,
          suspicious: 1,
          harmless: 12,
          undetected: 0,
        },
        tags: ["phishing"],
      },
    },
  } satisfies VTEntityResponse,

  fileSha256: {
    data: {
      id: "a1b2c3d4e5f6789012345678901234567890abcdef1234567890abcdef123456",
      type: "file",
      attributes: {
        last_analysis_date: FIXTURE_OBSERVED_AT_UNIX,
        last_analysis_stats: {
          malicious: 47,
          suspicious: 4,
          harmless: 2,
          undetected: 19,
        },
        tags: ["icedid", "loader", "trojan"],
      },
    },
  } satisfies VTEntityResponse,
} as const;

// ── Mandiant POST /token + GET /v4/indicator ─────────────────────────────────

export interface MandiantIndicatorPage {
  indicators: Array<{
    id: string;
    type: "ipv4" | "fqdn" | "url" | "md5" | "sha256";
    value: string;
    first_seen: string;
    last_seen: string;
    mscore: number;
    associated_actors?: Array<{ id: string; name: string }>;
    attack_patterns?: Array<{ id: string; mitre_id: string }>;
  }>;
  next_page_token?: string;
}

export const mandiantApiResponses = {
  oauthToken: { access_token: "mandiant-fixture-token", expires_in: 3600 },
  indicatorPage: {
    indicators: [
      {
        id: "ind-apt29-ipv4-001",
        type: "ipv4",
        value: "185.220.101.42",
        first_seen: "2026-01-15T00:00:00.000Z",
        last_seen: FIXTURE_OBSERVED_AT,
        mscore: 92,
        associated_actors: [{ id: "threat-actor-apt29", name: "APT29" }],
        attack_patterns: [
          { id: "ap-1", mitre_id: "T1071.001" },
          { id: "ap-2", mitre_id: "T1573.002" },
        ],
      },
    ],
  } satisfies MandiantIndicatorPage,
} as const;

// ── Recorded Future GET /v2/risklist ─────────────────────────────────────────

export interface RFRiskListResponse {
  data: {
    results: Array<{
      entity: {
        id: string;
        name: string;
        type: "IpAddress" | "InternetDomainName" | "URL" | "Hash" | "EmailAddress";
      };
      risk: {
        score: number;
        criticality: number;
        criticalityLabel: string;
        rules?: number;
      };
      timestamps?: { lastSeen?: string };
      evidenceDetails?: Array<{ summary: string }>;
    }>;
  };
}

export const recordedFutureApiResponses = {
  riskList: {
    data: {
      results: [
        {
          entity: {
            id: "rf-entity-ip-001",
            name: "203.0.113.50",
            type: "IpAddress",
          },
          risk: {
            score: 88,
            criticality: 4,
            criticalityLabel: "Very Critical",
            rules: 12,
          },
          timestamps: { lastSeen: FIXTURE_OBSERVED_AT },
          evidenceDetails: [
            { summary: "Recorded Future: risk 88 (Very Critical) — C2 infrastructure" },
          ],
        },
      ],
    },
  } satisfies RFRiskListResponse,
} as const;

// ── Abuse.ch URLhaus POST /v1/urls/recent/ ───────────────────────────────────

export interface UrlhausRecentResponse {
  query_status: string;
  urls?: Array<{
    id: string;
    url: string;
    url_status: string;
    host: string;
    dateadded: string;
    threat: string;
    tags?: string[];
  }>;
}

export const abuseChApiResponses = {
  recentUrls: {
    query_status: "ok",
    urls: [
      {
        id: "1234567",
        url: "https://cdn-deliv.xyz/payload.exe",
        url_status: "online",
        host: "cdn-deliv.xyz",
        dateadded: FIXTURE_OBSERVED_AT,
        threat: "malware_download",
        tags: ["phishing"],
      },
    ],
  } satisfies UrlhausRecentResponse,
} as const;
