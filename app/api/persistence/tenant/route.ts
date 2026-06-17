import { NextResponse } from "next/server";
import { getTenantCoreSnapshotAction } from "@/lib/persistence/actions";
import { isPersistenceEnabled } from "@/lib/persistence/config";

export async function GET() {
  if (!isPersistenceEnabled()) {
    return NextResponse.json({ enabled: false, snapshot: null });
  }

  const snapshot = await getTenantCoreSnapshotAction();
  return NextResponse.json({ enabled: true, snapshot });
}
