import { NextResponse } from "next/server";
import { taxiiApiRootDocument } from "@/lib/taxii/server";

export async function GET(request: Request) {
  const origin = new URL(request.url).origin;
  return NextResponse.json(taxiiApiRootDocument(origin), {
    headers: {
      "content-type": "application/taxii+json;version=2.1",
    },
  });
}
