import type { DeveloperApiMethod } from "@/lib/api/developer-catalog";

/** Public mock examples for API v1 docs — Python requests + JSON responses. */

export interface DeveloperApiExample {
  method: DeveloperApiMethod;
  path: string;
  title: string;
  description: string;
  /** Python `requests` snippet shown in the docs. */
  python: string;
  requestHeaders?: Record<string, string>;
  requestBody?: unknown;
  responseStatus: number;
  responseBody: unknown;
}

function pythonLiteral(value: unknown): string {
  return JSON.stringify(value, null, 4);
}

function pythonGet(path: string, query = ""): string {
  return `import requests

BASE = "https://YOUR_TENANT_HOST"
TOKEN = "pk_live_••••••••••••"

headers = {
    "Authorization": f"Bearer {TOKEN}",
}

response = requests.get(
    f"{BASE}${path}${query}",
    headers=headers,
    timeout=30,
)
response.raise_for_status()
data = response.json()
print(data)`;
}

function pythonJson(method: string, path: string, body?: unknown): string {
  const verb = method.toLowerCase();
  const lines = [
    "import requests",
    "",
    'BASE = "https://YOUR_TENANT_HOST"',
    'TOKEN = "pk_live_••••••••••••"',
    "",
    "headers = {",
    '    "Authorization": f"Bearer {TOKEN}",',
  ];
  if (body !== undefined) {
    lines.push('    "Content-Type": "application/json",');
  }
  lines.push("}", "");
  if (body !== undefined) {
    lines.push(`payload = ${pythonLiteral(body)}`, "");
    lines.push(`response = requests.${verb}(`);
    lines.push(`    f"{BASE}${path}",`);
    lines.push("    headers=headers,");
    lines.push("    json=payload,");
    lines.push("    timeout=30,");
    lines.push(")");
  } else {
    lines.push(`response = requests.${verb}(`);
    lines.push(`    f"{BASE}${path}",`);
    lines.push("    headers=headers,");
    lines.push("    timeout=30,");
    lines.push(")");
  }
  lines.push("response.raise_for_status()");
  lines.push("data = response.json()");
  lines.push("print(data)");
  return lines.join("\n");
}

const PAGE = {
  limit: 50,
  cursor: undefined as string | undefined,
  nextCursor: "ind_032",
  hasMore: true,
};

/** Shared OEM verdict product mock — reused by verdict + batch-result examples. */
const SAMPLE_VERDICT = {
  id: "ver_9f2c17a4",
  observable: { type: "ip", value: "45.148.10.141" },
  verdict: {
    score: 696,
    bucket: "high",
    confidence: 0.86,
    uncertaintyLow: 640,
    uncertaintyHigh: 742,
    completeness: 0.9,
  },
  hypotheses: [],
  evidence: [
    {
      claimType: "reputation_assertion",
      claimSummary: "210k abuse reports — SSH brute-force, all blocked",
      signal: "supporting",
      sourceId: "src_abuseipdb",
      sourceName: "AbuseIPDB",
      observedAt: "2026-07-25T22:00:00.000Z",
      retrievedAt: "2026-07-26T12:00:00.000Z",
    },
  ],
  engineVersion: "v0.3.1",
  hypothesisLibraryVersion: "hyp-lib-2026.07",
  computedAt: "2026-07-26T12:00:00.000Z",
  cacheAge: 0,
  permalink: "https://YOUR_TENANT_HOST/v/ver_9f2c17a4",
  attributionRequired: true,
  attributionText: "Verdict by Intellescope",
};

export const DEVELOPER_API_EXAMPLES: DeveloperApiExample[] = [
  {
    method: "GET",
    path: "/api/v1/indicators",
    title: "List indicators",
    description:
      "Returns a page of indicator summaries. Pass limit (1–100) and an optional page token from the previous page’s pagination.nextCursor.",
    python: pythonGet("/api/v1/indicators", "?limit=2"),
    responseStatus: 200,
    responseBody: {
      data: [
        {
          id: "ind_033",
          type: "ip",
          value: "203.0.113.45",
          state: "published",
          sensitivity: "TLP:AMBER",
          activityClass: "c2",
          tags: ["beacon", "finance"],
          description: "Beaconing from finance subnet",
          createdAt: "2026-05-14T12:00:00.000Z",
          updatedAt: "2026-05-20T09:10:00.000Z",
          evidenceCount: 4,
        },
      ],
      pagination: { ...PAGE, limit: 2 },
    },
  },
  {
    method: "POST",
    path: "/api/v1/indicators",
    title: "Submit an indicator",
    description:
      "Creates a provisional indicator. Context is required — bare values are rejected. activityClass and sensitivity must use platform vocabulary.",
    python: pythonJson("POST", "/api/v1/indicators", {
      type: "ip",
      value: "203.0.113.50",
      activityClass: "c2",
      sensitivity: "TLP:AMBER",
      context: "Observed beaconing from finance subnet during IR-4412.",
      tags: ["beacon"],
    }),
    requestBody: {
      type: "ip",
      value: "203.0.113.50",
      activityClass: "c2",
      sensitivity: "TLP:AMBER",
      context: "Observed beaconing from finance subnet during IR-4412.",
      tags: ["beacon"],
    },
    responseStatus: 201,
    responseBody: {
      data: {
        id: "ind_044",
        type: "ip",
        value: "203.0.113.50",
        state: "provisional",
        sensitivity: "TLP:AMBER",
        activityClass: "c2",
        tags: ["beacon"],
        createdAt: "2026-07-12T16:00:00.000Z",
        updatedAt: "2026-07-12T16:00:00.000Z",
        evidenceCount: 1,
      },
    },
  },
  {
    method: "GET",
    path: "/api/v1/indicators/:id",
    title: "Get indicator detail",
    description: "Includes attached evidence claims and attribution arrays.",
    python: pythonGet("/api/v1/indicators/ind_033"),
    responseStatus: 200,
    responseBody: {
      data: {
        id: "ind_033",
        type: "ip",
        value: "203.0.113.45",
        state: "published",
        sensitivity: "TLP:AMBER",
        activityClass: "c2",
        tags: ["beacon"],
        createdAt: "2026-05-14T12:00:00.000Z",
        updatedAt: "2026-05-20T09:10:00.000Z",
        evidenceCount: 2,
        threatGroupIds: ["tg_apt29"],
        campaignIds: [],
        mitreTechniques: ["T1071"],
        internalObservation: true,
        isMassScanner: false,
        evidence: [
          {
            id: "ev_1",
            claimType: "reputation_assertion",
            claimSummary: "Malicious reputation from vendor feed",
            sourceId: "src_virustotal",
            sourceConfidence: 0.82,
            observedAt: "2026-05-19T00:00:00.000Z",
            assertedAt: "2026-05-19T00:05:00.000Z",
            signal: "supporting",
          },
        ],
      },
    },
  },
  {
    method: "PATCH",
    path: "/api/v1/indicators/:id",
    title: "Update or promote / deprecate",
    description:
      "Patch curation fields, or set state to published (promote) or deprecated.",
    python: pythonJson("PATCH", "/api/v1/indicators/ind_044", {
      description: "Confirmed C2 after IR-4412",
      state: "published",
    }),
    requestBody: {
      description: "Confirmed C2 after IR-4412",
      tags: ["beacon", "confirmed"],
      activityClass: "c2",
      state: "published",
    },
    responseStatus: 200,
    responseBody: {
      data: {
        id: "ind_044",
        type: "ip",
        value: "203.0.113.50",
        state: "published",
        sensitivity: "TLP:AMBER",
        activityClass: "c2",
        tags: ["beacon", "confirmed"],
        description: "Confirmed C2 after IR-4412",
        createdAt: "2026-07-12T16:00:00.000Z",
        updatedAt: "2026-07-12T16:05:00.000Z",
        evidenceCount: 1,
      },
    },
  },
  {
    method: "DELETE",
    path: "/api/v1/indicators/:id",
    title: "Deprecate an indicator",
    description:
      "Soft-delete: sets state to deprecated. Evidence is retained for chain of custody.",
    python: pythonJson("DELETE", "/api/v1/indicators/ind_044"),
    responseStatus: 200,
    responseBody: {
      data: {
        id: "ind_044",
        type: "ip",
        value: "203.0.113.50",
        state: "deprecated",
        sensitivity: "TLP:AMBER",
        activityClass: "c2",
        tags: ["beacon"],
        createdAt: "2026-07-12T16:00:00.000Z",
        updatedAt: "2026-07-12T17:00:00.000Z",
        evidenceCount: 1,
      },
      meta: { softDeleted: true, state: "deprecated" },
    },
  },
  {
    method: "GET",
    path: "/api/v1/evidence",
    title: "List evidence",
    description:
      "Evidence is append-only. Filter with indicatorId when you need claims for one IOC.",
    python: pythonGet("/api/v1/evidence", "?indicatorId=ind_033&limit=10"),
    responseStatus: 200,
    responseBody: {
      data: [
        {
          id: "ev_1",
          claimType: "human_analyst_assertion",
          claimSummary: "Observed beaconing from finance subnet during IR-4412.",
          sourceId: "src_analyst",
          sourceConfidence: 0.9,
          observedAt: "2026-07-12T15:55:00.000Z",
          assertedAt: "2026-07-12T16:00:00.000Z",
          signal: "supporting",
        },
      ],
      pagination: { limit: 10, hasMore: false },
    },
  },
  {
    method: "GET",
    path: "/api/v1/cases",
    title: "List cases",
    description: "Analytical workspaces for coordinating response.",
    python: pythonGet("/api/v1/cases", "?limit=5"),
    responseStatus: 200,
    responseBody: {
      data: [
        {
          id: "case_a1",
          title: "Finance subnet beacon review",
          status: "open",
          severity: "elevated",
          indicatorIds: ["ind_033"],
          assigneeId: "u_priya",
          createdAt: "2026-07-10T10:00:00.000Z",
          updatedAt: "2026-07-11T08:00:00.000Z",
        },
      ],
      pagination: { limit: 5, hasMore: false },
    },
  },
  {
    method: "POST",
    path: "/api/v1/cases",
    title: "Create a case",
    description: "title, severity, and summary are required.",
    python: pythonJson("POST", "/api/v1/cases", {
      title: "Finance subnet beacon review",
      severity: "elevated",
      summary: "Correlating C2 candidates from IR-4412.",
      indicatorIds: ["ind_033"],
    }),
    requestBody: {
      title: "Finance subnet beacon review",
      severity: "elevated",
      summary: "Correlating C2 candidates from IR-4412.",
      indicatorIds: ["ind_033"],
    },
    responseStatus: 201,
    responseBody: {
      data: {
        id: "case_b2",
        title: "Finance subnet beacon review",
        status: "open",
        severity: "elevated",
        indicatorIds: ["ind_033"],
        assigneeId: "u_priya",
        createdAt: "2026-07-12T16:10:00.000Z",
        updatedAt: "2026-07-12T16:10:00.000Z",
      },
    },
  },
  {
    method: "GET",
    path: "/api/v1/cases/:id",
    title: "Get one case",
    description: "Fetch a single case by id.",
    python: pythonGet("/api/v1/cases/case_b2"),
    responseStatus: 200,
    responseBody: {
      data: {
        id: "case_b2",
        title: "Finance subnet beacon review",
        status: "open",
        severity: "elevated",
        indicatorIds: ["ind_033"],
        assigneeId: "u_priya",
        createdAt: "2026-07-12T16:10:00.000Z",
        updatedAt: "2026-07-12T16:10:00.000Z",
      },
    },
  },
  {
    method: "PATCH",
    path: "/api/v1/cases/:id",
    title: "Update a case",
    description:
      "Change assignment, severity, summary, indicators, or status. Resolving statuses require resolutionNote.",
    python: pythonJson("PATCH", "/api/v1/cases/case_b2", {
      status: "in_progress",
      assignedTo: "u_alex",
    }),
    requestBody: { status: "in_progress", assignedTo: "u_alex" },
    responseStatus: 200,
    responseBody: {
      data: {
        id: "case_b2",
        title: "Finance subnet beacon review",
        status: "in_progress",
        severity: "elevated",
        indicatorIds: ["ind_033"],
        assigneeId: "u_alex",
        createdAt: "2026-07-12T16:10:00.000Z",
        updatedAt: "2026-07-12T16:20:00.000Z",
      },
    },
  },
  {
    method: "DELETE",
    path: "/api/v1/cases/:id",
    title: "Close a case (cold)",
    description: "Soft-delete: moves the case to cold. History remains.",
    python: pythonJson("DELETE", "/api/v1/cases/case_b2"),
    responseStatus: 200,
    responseBody: {
      data: {
        id: "case_b2",
        title: "Finance subnet beacon review",
        status: "cold",
        severity: "elevated",
        indicatorIds: ["ind_033"],
        assigneeId: "u_alex",
        createdAt: "2026-07-12T16:10:00.000Z",
        updatedAt: "2026-07-12T18:00:00.000Z",
      },
      meta: { softDeleted: true, status: "cold" },
    },
  },
  {
    method: "GET",
    path: "/api/v1/dispositions",
    title: "List dispositions",
    description: "Closed-loop outcomes when an indicator met your controls.",
    python: pythonGet("/api/v1/dispositions", "?indicatorId=ind_033"),
    responseStatus: 200,
    responseBody: {
      data: [
        {
          id: "disp_1",
          indicatorId: "ind_033",
          controlId: "ctrl_edr",
          controlKind: "edr",
          deployedAt: "2026-05-15T00:00:00.000Z",
          outcome: "blocked",
          analystConfirmed: true,
          encounterCount: 12,
          blockCount: 12,
          lastEncounterAt: "2026-05-20T08:00:00.000Z",
        },
      ],
      pagination: { limit: 50, hasMore: false },
    },
  },
  {
    method: "GET",
    path: "/api/v1/sources",
    title: "List sources",
    description: "Contributing sources and reliability metadata for your tenant.",
    python: pythonGet("/api/v1/sources"),
    responseStatus: 200,
    responseBody: {
      data: [
        {
          id: "src_greynoise",
          name: "GreyNoise",
          category: "vendor",
          reliability: 0.94,
          independentDimension: "internet_scanning",
          description: "Internet-wide background noise classification.",
        },
      ],
      pagination: { limit: 50, hasMore: false },
    },
  },
  {
    method: "GET",
    path: "/api/v1/threat-groups",
    title: "List threat groups",
    description: "Canonical actor records with aliases.",
    python: pythonGet("/api/v1/threat-groups"),
    responseStatus: 200,
    responseBody: {
      data: [
        {
          id: "tg_apt29",
          canonicalName: "APT29",
          aliases: ["Cozy Bear", "Midnight Blizzard"],
          motivation: "espionage",
          origin: "RU",
          active: true,
          attackTechniques: ["T1071", "T1566"],
        },
      ],
      pagination: { limit: 50, hasMore: false },
    },
  },
  {
    method: "GET",
    path: "/api/v1/threat-groups/:id",
    title: "Get one threat group",
    description: "Fetch a single threat group by id.",
    python: pythonGet("/api/v1/threat-groups/tg_apt29"),
    responseStatus: 200,
    responseBody: {
      data: {
        id: "tg_apt29",
        canonicalName: "APT29",
        aliases: ["Cozy Bear", "Midnight Blizzard"],
        motivation: "espionage",
        origin: "RU",
        active: true,
        attackTechniques: ["T1071", "T1566"],
      },
    },
  },
  {
    method: "PATCH",
    path: "/api/v1/threat-groups/:id",
    title: "Update a threat group",
    description: "Patch name, aliases, motivation, origin, active, or ATT&CK techniques.",
    python: pythonJson("PATCH", "/api/v1/threat-groups/tg_apt29", {
      aliases: ["Cozy Bear", "Midnight Blizzard", "The Dukes"],
      justification: "Alias update from sector advisory",
    }),
    requestBody: {
      aliases: ["Cozy Bear", "Midnight Blizzard", "The Dukes"],
      justification: "Alias update from sector advisory",
    },
    responseStatus: 200,
    responseBody: {
      data: {
        id: "tg_apt29",
        canonicalName: "APT29",
        aliases: ["Cozy Bear", "Midnight Blizzard", "The Dukes"],
        motivation: "espionage",
        origin: "RU",
        active: true,
        attackTechniques: ["T1071", "T1566"],
      },
    },
  },
  {
    method: "GET",
    path: "/api/v1/campaigns",
    title: "List campaigns",
    description: "Campaign timeline records linked to threat groups.",
    python: pythonGet("/api/v1/campaigns"),
    responseStatus: 200,
    responseBody: {
      data: [
        {
          id: "camp_1",
          name: "Winter phishing wave",
          threatGroupId: "tg_apt29",
          startedAt: "2026-01-01T00:00:00.000Z",
          summary: "Credential harvest against finance users.",
        },
      ],
      pagination: { limit: 50, hasMore: false },
    },
  },
  {
    method: "GET",
    path: "/api/v1/campaigns/:id",
    title: "Get one campaign",
    description: "Fetch a single campaign by id.",
    python: pythonGet("/api/v1/campaigns/camp_1"),
    responseStatus: 200,
    responseBody: {
      data: {
        id: "camp_1",
        name: "Winter phishing wave",
        threatGroupId: "tg_apt29",
        startedAt: "2026-01-01T00:00:00.000Z",
        summary: "Credential harvest against finance users.",
      },
    },
  },
  {
    method: "PATCH",
    path: "/api/v1/campaigns/:id",
    title: "Update a campaign",
    description: "Update name, summary, dates, or threatGroupId.",
    python: pythonJson("PATCH", "/api/v1/campaigns/camp_1", {
      summary: "Credential harvest — closed after mailbox resets.",
      endedAt: "2026-02-01T00:00:00.000Z",
    }),
    requestBody: {
      summary: "Credential harvest — closed after mailbox resets.",
      endedAt: "2026-02-01T00:00:00.000Z",
    },
    responseStatus: 200,
    responseBody: {
      data: {
        id: "camp_1",
        name: "Winter phishing wave",
        threatGroupId: "tg_apt29",
        startedAt: "2026-01-01T00:00:00.000Z",
        endedAt: "2026-02-01T00:00:00.000Z",
        summary: "Credential harvest — closed after mailbox resets.",
      },
    },
  },
  {
    method: "DELETE",
    path: "/api/v1/campaigns/:id",
    title: "Delete a campaign",
    description: "Removes the campaign record. Prefer ending the campaign when history matters.",
    python: pythonJson("DELETE", "/api/v1/campaigns/camp_1"),
    responseStatus: 200,
    responseBody: {
      data: { id: "camp_1" },
      meta: { deleted: true },
    },
  },
  {
    method: "GET",
    path: "/api/v1/audit",
    title: "List audit events",
    description:
      "Immutable activity log. Non-admins receive their own events; admins can read the full tenant log.",
    python: pythonGet("/api/v1/audit", "?limit=5"),
    responseStatus: 200,
    responseBody: {
      data: [
        {
          id: "aud_1",
          at: "2026-07-12T16:05:00.000Z",
          actorId: "u_priya",
          actorKind: "user",
          action: "indicator.promote",
          resourceKind: "indicator",
          resourceId: "ind_044",
        },
      ],
      pagination: { limit: 5, hasMore: true, nextCursor: "aud_0" },
    },
  },
  {
    method: "GET",
    path: "/api/v1/users/me",
    title: "Export my data",
    description:
      "GDPR Art. 15 export of the authenticated user’s profile and API key metadata (secrets never included).",
    python: pythonGet("/api/v1/users/me"),
    responseStatus: 200,
    responseBody: {
      exportedAt: "2026-07-12T16:30:00.000Z",
      personalData: {
        id: "u_priya",
        email: "priya.iyer@example.com",
        fullName: "Priya Iyer",
        role: "user",
        positionTitle: "Senior Threat Intelligence Analyst",
      },
      apiKeys: [
        {
          id: "pak_1",
          name: "local triage script",
          prefix: "pk_live_…3d58",
          status: "active",
          createdAt: "2026-07-01T00:00:00.000Z",
        },
      ],
    },
  },
  {
    method: "POST",
    path: "/api/v1/verdicts",
    title: "Compute a verdict",
    description:
      "Computes an OEM verdict for one observable and bills a unique-observable if new this month. Send Idempotency-Key to make retries safe. Sandbox keys (pk_test_) return synthetic verdicts and never bill. Use format: \"stix\" for a STIX 2.1 Opinion note.",
    python: pythonJson("POST", "/api/v1/verdicts", {
      type: "ip",
      value: "45.148.10.141",
    }),
    requestHeaders: { "Idempotency-Key": "b7c1f0a2-6e3d-4a19-9f4e-2c8a1d0b5e77" },
    requestBody: { type: "ip", value: "45.148.10.141", format: "json" },
    responseStatus: 200,
    responseBody: { data: SAMPLE_VERDICT },
  },
  {
    method: "GET",
    path: "/api/v1/verdicts/:id",
    title: "Retrieve a verdict",
    description:
      "Fetches a previously computed verdict by id. Re-reads are free — they do not consume unique-observable quota.",
    python: pythonGet("/api/v1/verdicts/ver_9f2c17a4"),
    responseStatus: 200,
    responseBody: { data: SAMPLE_VERDICT },
  },
  {
    method: "POST",
    path: "/api/v1/verdicts/:id/outcome",
    title: "Report an outcome",
    description:
      "Report how the verdict resolved in your environment. Free and unmetered — this closed-loop signal improves calibration.",
    python: pythonJson("POST", "/api/v1/verdicts/ver_9f2c17a4/outcome", {
      outcome: "malicious",
      note: "Blocked at the mail gateway.",
    }),
    requestBody: { outcome: "malicious", note: "Blocked at the mail gateway." },
    responseStatus: 200,
    responseBody: {
      data: {
        verdictId: "ver_9f2c17a4",
        outcome: "malicious",
        note: "Blocked at the mail gateway.",
        reportedAt: "2026-07-26T13:00:00.000Z",
        reporterTenantId: "tnt_acme",
      },
      metered: false,
      message:
        "Outcome recorded. This endpoint is free and does not consume unique-observable quota.",
    },
  },
  {
    method: "POST",
    path: "/api/v1/batches",
    title: "Submit a batch",
    description:
      "Queues an async batch of observables and returns 202 with a poll URL. Each unique observable in the batch meters the same as a single verdict.",
    python: pythonJson("POST", "/api/v1/batches", {
      items: [
        { type: "ip", value: "45.148.10.141" },
        { type: "domain", value: "malware-c2.example" },
      ],
    }),
    requestBody: {
      items: [
        { type: "ip", value: "45.148.10.141" },
        { type: "domain", value: "malware-c2.example" },
      ],
    },
    responseStatus: 202,
    responseBody: {
      data: {
        id: "batch_7c3d10f2",
        status: "queued",
        createdAt: "2026-07-26T13:05:00.000Z",
        itemCount: 2,
        poll: "/api/v1/batches/batch_7c3d10f2",
        results: "/api/v1/batches/batch_7c3d10f2/results",
      },
    },
  },
  {
    method: "GET",
    path: "/api/v1/batches/:id",
    title: "Poll batch status",
    description:
      "Poll for job status. A worker that stalls for 15 minutes is reaped to failed so a job never hangs forever.",
    python: pythonGet("/api/v1/batches/batch_7c3d10f2"),
    responseStatus: 200,
    responseBody: {
      data: {
        id: "batch_7c3d10f2",
        status: "completed",
        createdAt: "2026-07-26T13:05:00.000Z",
        updatedAt: "2026-07-26T13:05:12.000Z",
        completedAt: "2026-07-26T13:05:12.000Z",
        itemCount: 2,
        resultCount: 2,
        error: null,
      },
    },
  },
  {
    method: "GET",
    path: "/api/v1/batches/:id/results",
    title: "Retrieve batch results",
    description: "Returns the completed verdict products once status is completed.",
    python: pythonGet("/api/v1/batches/batch_7c3d10f2/results"),
    responseStatus: 200,
    responseBody: {
      data: [
        SAMPLE_VERDICT,
        {
          ...SAMPLE_VERDICT,
          id: "ver_4b8e02d1",
          observable: { type: "domain", value: "malware-c2.example" },
          permalink: "https://YOUR_TENANT_HOST/v/ver_4b8e02d1",
        },
      ],
    },
  },
  {
    method: "GET",
    path: "/api/v1/usage",
    title: "Check usage",
    description:
      "Unique-observable usage for the current billing month. Soft-capped — you are never hard-blocked; overage bills per unit above the pool.",
    python: pythonGet("/api/v1/usage"),
    responseStatus: 200,
    responseBody: {
      data: {
        plan: "build",
        periodStart: "2026-07-01T00:00:00.000Z",
        periodEnd: "2026-08-01T00:00:00.000Z",
        uniqueUsed: 6482,
        uniqueLimit: 10000,
        uniqueRemaining: 3518,
        overageUnits: 0,
        overageUsdPerUnit: 0.06,
        softCapped: true,
        alertAt80: false,
        alertAt100: false,
        features: {
          webhooks: true,
          sla: null,
          attributionRequired: true,
          redistributionRights: false,
        },
      },
    },
  },
  {
    method: "GET",
    path: "/api/v1/openapi",
    title: "Fetch the OpenAPI document",
    description:
      "Published OpenAPI 3.0 spec for the whole v1 surface. Public — the Authorization header is optional here.",
    python: pythonGet("/api/v1/openapi"),
    responseStatus: 200,
    responseBody: {
      openapi: "3.0.3",
      info: { title: "Intellescope API", version: "v1" },
      paths: {
        "/api/v1/verdicts": { post: { summary: "Compute an OEM verdict" } },
      },
    },
  },
];

export const DEVELOPER_API_ERROR_EXAMPLES = [
  {
    status: 401,
    body: {
      error: {
        code: "unauthorized",
        message: "Invalid or missing API key",
      },
    },
  },
  {
    status: 403,
    body: {
      error: {
        code: "forbidden",
        message: "Permission denied",
      },
    },
  },
  {
    status: 404,
    body: {
      error: {
        code: "not_found",
        message: "Indicator not found",
      },
    },
  },
  {
    status: 400,
    body: {
      error: {
        code: "bad_request",
        message: "Validation failed.",
        details: [
          {
            code: "context_required",
            message: "Analytical context is required with every submission.",
          },
        ],
      },
    },
  },
] as const;
