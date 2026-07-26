import { NextResponse } from "next/server";
import { apiNotFound } from "@/lib/api/errors";
import { resolveOemAuth, withOemUsageHeaders } from "@/lib/oem/api-helpers";
import { getOemVerdict } from "@/lib/oem/verdict-store";
import { oemVerdictToStixOpinionNote } from "@/lib/oem/verdict-product";

export async function GET(
  request: Request,
  { params }: { params: { id: string } }
) {
  const auth = await resolveOemAuth(request);
  if (auth instanceof NextResponse) return auth;

  const product = await getOemVerdict(auth.tenantId, params.id);
  if (!product) return apiNotFound("Verdict not found.");

  const url = new URL(request.url);
  const format = url.searchParams.get("format");
  const payload =
    format === "stix"
      ? { data: oemVerdictToStixOpinionNote(product), verdict: product }
      : { data: product };

  return withOemUsageHeaders(NextResponse.json(payload), auth);
}
