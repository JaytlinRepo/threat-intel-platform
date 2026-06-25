import { NextResponse } from "next/server";
import { taxiiDiscoveryDocument } from "@/lib/taxii/server";

export async function GET(request: Request) {
  const origin = new URL(request.url).origin;
  return NextResponse.json(taxiiDiscoveryDocument(origin), {
    headers: {
      "content-type": "application/taxii+json;version=2.1",
    },
  });
}
