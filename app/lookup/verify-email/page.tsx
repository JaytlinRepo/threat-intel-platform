import { redirect } from "next/navigation";
import { SIGNUP_VERIFY_PATH } from "@/lib/ide/pending-signup";

export const dynamic = "force-dynamic";

/** Legacy Lookup email links — new signups verify at /signup/verify before account creation. */
export default async function LegacyVerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; emailToken?: string }>;
}) {
  const params = await searchParams;
  const emailToken = params.emailToken?.trim() || params.token?.trim();
  const target = emailToken
    ? `${SIGNUP_VERIFY_PATH}?emailToken=${encodeURIComponent(emailToken)}`
    : SIGNUP_VERIFY_PATH;
  redirect(target);
}
