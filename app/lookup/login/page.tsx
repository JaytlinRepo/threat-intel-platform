import { redirect } from "next/navigation";
import { buildLookupLoginUrl } from "@/lib/lookup-product";

/** Legacy route — canonical sign-in is `/login`. */
export default function LegacyLookupLoginPage({
  searchParams,
}: {
  searchParams: { callbackUrl?: string };
}) {
  const callbackUrl = searchParams.callbackUrl?.trim();
  redirect(callbackUrl ? buildLookupLoginUrl(callbackUrl) : buildLookupLoginUrl());
}
