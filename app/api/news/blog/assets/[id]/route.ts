import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/client";
import { isDatabaseConfigured } from "@/lib/db/config";

export const runtime = "nodejs";

const ALLOWED_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
]);

export async function GET(
  _request: Request,
  { params }: { params: { id: string } }
) {
  if (!isDatabaseConfigured() || !params.id) {
    return new NextResponse("Not found", { status: 404 });
  }

  const asset = await prisma.blogAsset.findUnique({
    where: { id: params.id },
    select: { bytes: true, contentType: true },
  });
  if (!asset || !ALLOWED_TYPES.has(asset.contentType)) {
    return new NextResponse("Not found", { status: 404 });
  }

  const body = Buffer.from(asset.bytes);
  return new NextResponse(body, {
    status: 200,
    headers: {
      "Content-Type": asset.contentType,
      "Content-Length": String(body.byteLength),
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
