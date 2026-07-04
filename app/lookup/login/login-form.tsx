"use client";

import { useState } from "react";
import Link from "next/link";
import { signIn } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { IdeShell } from "@/components/ide/ide-shell";
import { LOOKUP_HOME_PATH } from "@/lib/lookup-product";

export default function IdeLoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const callbackUrl = searchParams.get("callbackUrl") || LOOKUP_HOME_PATH;
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const result = await signIn("credentials", {
        email: email.trim(),
        password,
        redirect: false,
      });
      if (result?.ok) {
        router.push(callbackUrl);
        return;
      }
      setError("Incorrect email or password.");
    } catch {
      setError("Sign-in is temporarily unavailable. Please try again.");
    }
    setBusy(false);
  }

  return (
    <IdeShell>
      <div className="mx-auto max-w-md px-6 py-16">
        <h1 className="text-[26px] font-medium">Sign in</h1>
        <form className="mt-8 space-y-3" onSubmit={onSubmit}>
          <input
            required
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email"
            className="w-full rounded-md border border-white/10 bg-card px-3 py-2.5 text-[15px]"
          />
          <input
            required
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Password"
            className="w-full rounded-md border border-white/10 bg-card px-3 py-2.5 text-[15px]"
          />
          {error && <p className="text-[13px] text-red-100/90">{error}</p>}
          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-md bg-[#D6D8D8] py-2.5 text-[15px] font-medium text-[#0F1523] disabled:opacity-60"
          >
            {busy ? <Loader2 className="mx-auto h-4 w-4 animate-spin" /> : "Sign in"}
          </button>
        </form>
        <p className="mt-6 text-center text-[14px] text-[#D6D8D8]/65">
          New here?{" "}
          <Link href="/signup" className="underline">
            Create account
          </Link>
        </p>
      </div>
    </IdeShell>
  );
}
