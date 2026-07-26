/**
 * Published OpenAPI 3.0 document for the OEM + inventory `/api/v1` surface.
 */

import { DEVELOPER_API_ENDPOINTS, DEVELOPER_API_AUTH_NOTE } from "@/lib/api/developer-catalog";
import { OEM_API_VERSION, OEM_DEPRECATION_POLICY_URL } from "./plans";
import { BRAND_NAME } from "@/lib/brand";

const OEM_PATHS: Record<string, unknown> = {
  "/api/v1/verdicts": {
    post: {
      summary: "Compute a verdict for one observable",
      operationId: "createVerdict",
      tags: ["OEM Verdicts"],
      parameters: [
        {
          name: "Idempotency-Key",
          in: "header",
          schema: { type: "string" },
          description: "Optional. Retries with the same key return the original response.",
        },
      ],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["type", "value"],
              properties: {
                type: {
                  type: "string",
                  enum: ["ip", "domain", "url", "email", "hash_sha256", "hash_md5"],
                },
                value: { type: "string" },
                format: { type: "string", enum: ["json", "stix"], default: "json" },
              },
            },
          },
        },
      },
      responses: {
        "200": { description: "Verdict product (unique observable metered once per month)" },
        "201": { description: "Created" },
      },
    },
  },
  "/api/v1/verdicts/{id}": {
    get: {
      summary: "Retrieve a previously computed verdict",
      operationId: "getVerdict",
      tags: ["OEM Verdicts"],
      parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
      responses: { "200": { description: "Verdict product" }, "404": { description: "Not found" } },
    },
  },
  "/api/v1/verdicts/{id}/outcome": {
    post: {
      summary: "Report resolution outcome (free, unmetered)",
      operationId: "reportVerdictOutcome",
      tags: ["OEM Verdicts"],
      parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["outcome"],
              properties: {
                outcome: {
                  type: "string",
                  enum: ["malicious", "benign", "false_positive", "inconclusive"],
                },
                note: { type: "string" },
              },
            },
          },
        },
      },
      responses: { "200": { description: "Outcome recorded" } },
    },
  },
  "/api/v1/batches": {
    post: {
      summary: "Submit an async batch of observables",
      operationId: "createBatch",
      tags: ["OEM Batches"],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["items"],
              properties: {
                items: {
                  type: "array",
                  items: {
                    type: "object",
                    required: ["type", "value"],
                    properties: {
                      type: { type: "string" },
                      value: { type: "string" },
                    },
                  },
                },
              },
            },
          },
        },
      },
      responses: { "202": { description: "Batch accepted" } },
    },
  },
  "/api/v1/batches/{id}": {
    get: {
      summary: "Poll batch status",
      operationId: "getBatch",
      tags: ["OEM Batches"],
      parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
      responses: { "200": { description: "Batch job" } },
    },
  },
  "/api/v1/batches/{id}/results": {
    get: {
      summary: "Retrieve batch results",
      operationId: "getBatchResults",
      tags: ["OEM Batches"],
      parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
      responses: { "200": { description: "Verdict products" } },
    },
  },
  "/api/v1/usage": {
    get: {
      summary: "Unique-observable usage for the current billing month",
      operationId: "getUsage",
      tags: ["OEM Usage"],
      responses: { "200": { description: "Usage snapshot" } },
    },
  },
  "/api/v1/openapi": {
    get: {
      summary: "This OpenAPI document",
      operationId: "getOpenApi",
      tags: ["Meta"],
      responses: { "200": { description: "OpenAPI 3.0 JSON" } },
    },
  },
};

export function buildOemOpenApiDocument(): Record<string, unknown> {
  const inventoryPaths: Record<string, unknown> = {};
  for (const endpoint of DEVELOPER_API_ENDPOINTS) {
    const path = endpoint.path.replace(/:([A-Za-z_]+)/g, "{$1}");
    const method = endpoint.method.toLowerCase();
    if (!inventoryPaths[path]) inventoryPaths[path] = {};
    (inventoryPaths[path] as Record<string, unknown>)[method] = {
      summary: endpoint.summary,
      tags: ["Tenant inventory"],
      description: endpoint.notes,
      responses: { "200": { description: "OK" } },
    };
  }

  return {
    openapi: "3.0.3",
    info: {
      title: `${BRAND_NAME} API`,
      version: OEM_API_VERSION,
      description: [
        DEVELOPER_API_AUTH_NOTE,
        "",
        "Deprecation policy: " + OEM_DEPRECATION_POLICY_URL,
        "OEM metering: unique observables per month (soft-cap). Outcome POST is free.",
        "Sandbox: Authorization Bearer pk_test_… returns synthetic verdicts without quota.",
      ].join("\n"),
      "x-deprecation-policy": OEM_DEPRECATION_POLICY_URL,
    },
    servers: [{ url: "/", description: "Current deployment" }],
    paths: { ...OEM_PATHS, ...inventoryPaths },
    components: {
      securitySchemes: {
        bearerAuth: {
          type: "http",
          scheme: "bearer",
          description: "pk_live_… production · pk_test_… sandbox",
        },
      },
    },
    security: [{ bearerAuth: [] }],
  };
}
