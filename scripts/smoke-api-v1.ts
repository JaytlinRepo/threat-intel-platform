/**
 * Smoke-test /api/v1/* against a running local server (default :3001).
 *
 * Usage:
 *   npm run test:api:v1
 *   BASE_URL=http://127.0.0.1:3001 npm run test:api:v1
 *
 * Mints a temporary personal API key for an existing DB user, hits every
 * catalogued GET route, then revokes the key.
 */
import { resolveLocalDevEnv } from "./resolve-local-dev-env.mjs";
import { generatePersonalApiKeyMaterial } from "../lib/api/api-key-crypto";
import { DEVELOPER_API_ENDPOINTS } from "../lib/api/developer-catalog";
import { prisma } from "../lib/db/client";

const BASE_URL = (process.env.BASE_URL ?? "http://127.0.0.1:3001").replace(/\/$/, "");

async function main() {
  const { env, databaseUrl, routingErrors } = await resolveLocalDevEnv();
  if (routingErrors.length > 0) {
    console.error("Local DB routing failed:", routingErrors.join("; "));
    process.exit(1);
  }
  process.env.DATABASE_URL = databaseUrl;
  for (const [key, value] of Object.entries(env)) {
    if (process.env[key] === undefined && typeof value === "string") {
      process.env[key] = value;
    }
  }

  const user =
    (await prisma.user.findFirst({
      where: { role: "developer", canRead: true },
      orderBy: { createdAt: "asc" },
    })) ??
    (await prisma.user.findFirst({
      where: { role: { in: ["user", "admin", "developer"] } },
      orderBy: { createdAt: "asc" },
    }));

  if (!user) {
    console.error("No tenant user found in the database to mint an API key for.");
    process.exit(1);
  }

  const material = generatePersonalApiKeyMaterial();
  await prisma.personalApiKey.create({
    data: {
      id: material.id,
      tenantId: user.tenantId,
      userId: user.id,
      name: `v1-smoke-${Date.now()}`,
      prefix: material.prefix,
      secretHash: material.secretHash,
      status: "active",
    },
  });

  console.log(`API v1 smoke against ${BASE_URL}`);
  console.log(`Auth as ${user.email} (${user.role}) · key ${material.prefix}`);

  const getEndpoints = DEVELOPER_API_ENDPOINTS.filter(
    (endpoint) => endpoint.method === "GET" && !endpoint.path.includes(":")
  );

  const results: Array<{ path: string; status: number; ok: boolean; detail: string }> = [];

  try {
    for (const endpoint of getEndpoints) {
      const url = `${BASE_URL}${endpoint.path}?limit=5`;
      const response = await fetch(url, {
        headers: { Authorization: `Bearer ${material.secret}` },
      });
      const bodyText = await response.text();
      let detail = `HTTP ${response.status}`;
      let ok = response.ok;
      try {
        const json = JSON.parse(bodyText) as {
          data?: unknown;
          pagination?: unknown;
          error?: { code?: string; message?: string };
          personalData?: unknown;
        };
        if (response.ok) {
          if (endpoint.path === "/api/v1/users/me") {
            ok = Boolean(json.personalData);
            detail = ok ? "personalData present" : "missing personalData";
          } else if (Array.isArray(json.data)) {
            detail = `data[${json.data.length}]`;
          } else if (json.data !== undefined) {
            detail = "data present";
          } else {
            ok = false;
            detail = "missing data envelope";
          }
        } else {
          detail = json.error?.message ?? detail;
        }
      } catch {
        ok = false;
        detail = bodyText.slice(0, 120) || detail;
      }
      results.push({ path: endpoint.path, status: response.status, ok, detail });
      console.log(`${ok ? "✓" : "✗"} GET ${endpoint.path} → ${response.status} (${detail})`);
    }

    // Spot-check detail + mutation routes
    const indicatorsRes = await fetch(`${BASE_URL}/api/v1/indicators?limit=1`, {
      headers: { Authorization: `Bearer ${material.secret}` },
    });
    if (indicatorsRes.ok) {
      const page = (await indicatorsRes.json()) as {
        data?: Array<{ id: string; tags?: string[] }>;
      };
      const indicatorId = page.data?.[0]?.id;
      const priorTags = page.data?.[0]?.tags ?? [];
      if (indicatorId) {
        const detailRes = await fetch(`${BASE_URL}/api/v1/indicators/${indicatorId}`, {
          headers: { Authorization: `Bearer ${material.secret}` },
        });
        const ok = detailRes.ok;
        results.push({
          path: `/api/v1/indicators/:id`,
          status: detailRes.status,
          ok,
          detail: ok ? indicatorId : await detailRes.text(),
        });
        console.log(
          `${ok ? "✓" : "✗"} GET /api/v1/indicators/:id → ${detailRes.status} (${indicatorId})`
        );

        const patchTag = `api-v1-smoke-${Date.now()}`;
        const patchRes = await fetch(`${BASE_URL}/api/v1/indicators/${indicatorId}`, {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${material.secret}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ tags: [...priorTags, patchTag] }),
        });
        const patchOk = patchRes.ok;
        results.push({
          path: "PATCH /api/v1/indicators/:id",
          status: patchRes.status,
          ok: patchOk,
          detail: patchOk ? patchTag : await patchRes.text(),
        });
        console.log(
          `${patchOk ? "✓" : "✗"} PATCH /api/v1/indicators/:id → ${patchRes.status}`
        );

        // Restore prior tags so smoke is non-destructive for inventory.
        await fetch(`${BASE_URL}/api/v1/indicators/${indicatorId}`, {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${material.secret}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ tags: priorTags }),
        });
      }
    }

    const campaignId = `camp_smoke_${Date.now()}`;
    await prisma.campaign.create({
      data: {
        id: campaignId,
        tenantId: user.tenantId,
        payload: {
          id: campaignId,
          name: "API v1 smoke campaign",
          startedAt: new Date().toISOString(),
          summary: "Temporary campaign for DELETE smoke",
        },
      },
    });
    const campaignPatch = await fetch(`${BASE_URL}/api/v1/campaigns/${campaignId}`, {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${material.secret}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ summary: "Updated by API v1 smoke" }),
    });
    results.push({
      path: "PATCH /api/v1/campaigns/:id",
      status: campaignPatch.status,
      ok: campaignPatch.ok,
      detail: campaignPatch.ok ? campaignId : await campaignPatch.text(),
    });
    console.log(
      `${campaignPatch.ok ? "✓" : "✗"} PATCH /api/v1/campaigns/:id → ${campaignPatch.status}`
    );

    const campaignDelete = await fetch(`${BASE_URL}/api/v1/campaigns/${campaignId}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${material.secret}` },
    });
    results.push({
      path: "DELETE /api/v1/campaigns/:id",
      status: campaignDelete.status,
      ok: campaignDelete.ok,
      detail: campaignDelete.ok ? campaignId : await campaignDelete.text(),
    });
    console.log(
      `${campaignDelete.ok ? "✓" : "✗"} DELETE /api/v1/campaigns/:id → ${campaignDelete.status}`
    );

    const unauthorized = await fetch(`${BASE_URL}/api/v1/indicators`, {
      headers: { Authorization: "Bearer pk_live_invalidtoken00" },
    });
    const unauthorizedOk = unauthorized.status === 401;
    results.push({
      path: "/api/v1/indicators (bad key)",
      status: unauthorized.status,
      ok: unauthorizedOk,
      detail: unauthorizedOk ? "rejected" : "expected 401",
    });
    console.log(
      `${unauthorizedOk ? "✓" : "✗"} GET /api/v1/indicators (bad key) → ${unauthorized.status}`
    );
  } finally {
    await prisma.personalApiKey.update({
      where: { id: material.id },
      data: { status: "revoked" },
    });
  }

  const failed = results.filter((r) => !r.ok);
  if (failed.length > 0) {
    console.error(`\nAPI v1 smoke failed (${failed.length}):`);
    for (const row of failed) {
      console.error(`  ${row.path} → ${row.status} ${row.detail}`);
    }
    process.exit(1);
  }

  console.log(`\nAPI v1 smoke passed (${results.length} checks).`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
