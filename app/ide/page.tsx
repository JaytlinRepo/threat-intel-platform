import { IdeHomeGate } from "@/components/ide/ide-home-gate";

export const dynamic = "force-dynamic";

export default async function IdePage({
  searchParams,
}: {
  searchParams: Promise<{ session?: string }>;
}) {
  const params = await searchParams;
  return <IdeHomeGate initialSessionId={params.session} />;
}
