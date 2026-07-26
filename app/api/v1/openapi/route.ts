import { NextResponse } from "next/server";
import { buildOemOpenApiDocument } from "@/lib/oem/openapi";

/** Published OpenAPI 3.0 — unauthenticated so integrators can fetch the contract. */
export async function GET() {
  return NextResponse.json(buildOemOpenApiDocument(), {
    headers: {
      "Cache-Control": "public, max-age=300",
      "X-Intellescope-Api-Version": "2026-07-26",
    },
  });
}
