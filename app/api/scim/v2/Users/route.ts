import { NextResponse } from "next/server";
import { defaultTenantId, isPersistenceEnabled } from "@/lib/persistence/config";
import { ensureTenant } from "@/lib/persistence/repositories/tenant";
import { upsertScimUser } from "@/lib/persistence/repositories/users";

function scimAuthorized(request: Request): boolean {
  const token =
    process.env.ENTRA_SCIM_TOKEN?.trim() || process.env.SCIM_BEARER_TOKEN?.trim();
  if (!token) return false;
  const auth = request.headers.get("authorization");
  return auth === `Bearer ${token}`;
}

/** Minimal SCIM 2.0 Users endpoint — provisions users from Entra / Okta. */
export async function POST(request: Request) {
  if (!isPersistenceEnabled()) {
    return NextResponse.json({ error: "persistence_required" }, { status: 503 });
  }
  if (!scimAuthorized(request)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const body = (await request.json()) as {
    userName?: string;
    displayName?: string;
    externalId?: string;
    active?: boolean;
  };

  const email = body.userName?.trim().toLowerCase();
  if (!email) {
    return NextResponse.json({ error: "userName required" }, { status: 400 });
  }

  await ensureTenant();
  const user = await upsertScimUser(defaultTenantId(), {
    email,
    fullName: body.displayName?.trim() || email,
    role: "user",
    externalId: body.externalId,
  });

  return NextResponse.json(
    {
      schemas: ["urn:ietf:params:scim:schemas:core:2.0:User"],
      id: user.id,
      userName: user.email,
      displayName: user.fullName,
      active: body.active !== false,
    },
    { status: 201 }
  );
}

export async function GET(request: Request) {
  if (!scimAuthorized(request)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  return NextResponse.json({
    schemas: ["urn:ietf:params:scim:api:messages:2.0:ListResponse"],
    totalResults: 0,
    Resources: [],
  });
}
