import { NextResponse } from "next/server";
import { resolveOemAuth, withOemUsageHeaders } from "@/lib/oem/api-helpers";
import { buildOemUsageSnapshot, oemUsageHeaders } from "@/lib/oem/metering";
import { OEM_FEATURES, OEM_OVERAGE_USD, OEM_UNIQUE_OBSERVABLES_MONTHLY } from "@/lib/oem/plans";

export async function GET(request: Request) {
  const auth = await resolveOemAuth(request);
  if (auth instanceof NextResponse) return auth;

  if (auth.sandbox) {
    return NextResponse.json({
      data: {
        sandbox: true,
        plan: "developer",
        uniqueUsed: 0,
        uniqueLimit: OEM_UNIQUE_OBSERVABLES_MONTHLY.developer,
        uniqueRemaining: OEM_UNIQUE_OBSERVABLES_MONTHLY.developer,
        softCapped: true,
        message: "Sandbox keys do not consume unique-observable quota.",
      },
    });
  }

  const snapshot = await buildOemUsageSnapshot({
    tenantId: auth.tenantId,
    plan: auth.oemPlan,
  });

  const response = NextResponse.json({
    data: {
      ...snapshot,
      features: OEM_FEATURES[auth.oemPlan],
      overageUsdPerUnit: OEM_OVERAGE_USD[auth.oemPlan],
    },
  });
  for (const [key, val] of Object.entries(oemUsageHeaders(snapshot))) {
    response.headers.set(key, val);
  }
  return withOemUsageHeaders(response, auth);
}
