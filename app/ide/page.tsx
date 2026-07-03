import { IdeHomeGate } from "@/components/ide/ide-home-gate";

export const dynamic = "force-dynamic";

export default async function IdePage({
  searchParams,
}: {
  searchParams: Promise<{ session?: string; mode?: string }>;
}) {
  const params = await searchParams;
  const initialMode = params.mode === "compare" ? "compare" : "lookup";
  return <IdeHomeGate initialSessionId={params.session} initialMode={initialMode} />;
}
