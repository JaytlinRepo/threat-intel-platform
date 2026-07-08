"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { signOut, useSession } from "next-auth/react";
import { Loader2 } from "lucide-react";
import { IdeShell } from "@/components/ide/ide-shell";
import { ideResendVerificationAction, ideVerifyEmailAction } from "@/lib/ide/actions";
import { LOOKUP_HOME_PATH, LOOKUP_VERIFY_EMAIL_PATH, buildLookupLoginUrl } from "@/lib/lookup-product";

export default function IdeVerifyEmailForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { data: session, update } = useSession();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [devLink, setDevLink] = useState<string | null>(null);

  useEffect(() => {
    const token = searchParams.get("token");
    if (!token) return;
    setBusy(true);
    void ideVerifyEmailAction(token)
      .then(async () => {
        await update();
        router.replace(LOOKUP_HOME_PATH);
      })
      .catch((err) => setMessage(err instanceof Error ? err.message : String(err)))
      .finally(() => setBusy(false));
  }, [searchParams, router, update]);

  async function resend() {
    setBusy(true);
    try {
      const result = await ideResendVerificationAction();
      setMessage("Verification email sent.");
      if (result.devLink) setDevLink(result.devLink);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  if (session?.emailVerified) {
    router.replace(LOOKUP_HOME_PATH);
    return null;
  }

  return (
    <IdeShell>
      <div className="mx-auto max-w-md px-6 py-16 text-center">
        <h1 className="text-[26px] font-medium">Verify your email</h1>
        <p className="mt-3 text-[15px] text-[#D6D8D8]/70">
          We sent a link to <strong>{session?.user?.email ?? "your inbox"}</strong>. Verification
          is required before you can run lookups.
        </p>
        {message && <p className="mt-4 text-[13px] text-[#D6D8D8]/80">{message}</p>}
        {devLink && (
          <p className="mt-4 break-all rounded-md border border-amber-500/25 bg-amber-500/10 p-3 text-[12px] text-amber-100/90">
            {devLink}
          </p>
        )}
        <button
          type="button"
          disabled={busy}
          onClick={() => void resend()}
          className="mt-6 rounded-md border border-white/15 px-4 py-2 text-[14px] disabled:opacity-60"
        >
          {busy ? <Loader2 className="mx-auto h-4 w-4 animate-spin" /> : "Resend email"}
        </button>
        <p className="mt-8 text-[13px] text-[#D6D8D8]/55">
          Wrong account?{" "}
          <button
            type="button"
            onClick={() => void signOut({ callbackUrl: buildLookupLoginUrl() })}
            className="underline hover:text-[#D6D8D8]/80"
          >
            Sign out
          </button>
        </p>
      </div>
    </IdeShell>
  );
}
