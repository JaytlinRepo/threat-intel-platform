"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useSession } from "next-auth/react";
import { ExternalLink, Loader2, ShieldCheck } from "lucide-react";
import { LegalFooterLinks } from "@/components/legal/legal-document";
import {
  resolveClientPending,
  writeLocalAcceptance,
  type LegalAcceptanceStatus,
} from "@/lib/legal/acceptance-client";
import { sanitizeAppCallbackUrl } from "@/lib/auth/safe-callback-url";
import { ROLE_LABEL } from "@/lib/rbac";
import { userFacingError } from "@/lib/user-facing-errors";
import { PageBrandHeader } from "@/components/shell/brand-mark";
import { ThemeToggle } from "@/components/shell/theme-toggle";
import { BRAND_NAME } from "@/lib/brand";
import type { Role } from "@/lib/types";

function sessionRole(role: string | undefined): Role {
  return role === "admin" ? "admin" : "user";
}

export function LegalAcceptForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { data: session, status } = useSession();

  const callbackUrl = sanitizeAppCallbackUrl(
    searchParams.get("callbackUrl"),
    "/lookup"
  );
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [acceptance, setAcceptance] = useState<LegalAcceptanceStatus | null>(null);
  const [error, setError] = useState<string | null>(null);

  const role = sessionRole(session?.role);
  const displayName =
    session?.user?.name?.trim() ||
    session?.user?.email?.trim() ||
    "Signed-in user";

  const loadStatus = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/legal/status", { credentials: "same-origin" });
      if (res.status === 401) {
        router.replace(`/login?callbackUrl=${encodeURIComponent("/legal/accept")}`);
        return;
      }
      const body = (await res.json()) as LegalAcceptanceStatus;
      if (!body.required) {
        router.replace(callbackUrl);
        return;
      }
      const pending = resolveClientPending(body, role);
      setAcceptance({ ...body, pending });
      if (pending.length === 0) router.replace(callbackUrl);
    } catch {
      setError("Could not load legal acceptance status.");
    } finally {
      setLoading(false);
    }
  }, [router, callbackUrl, role]);

  useEffect(() => {
    if (status === "loading") return;
    if (status === "unauthenticated") {
      router.replace(`/login?callbackUrl=${encodeURIComponent("/legal/accept")}`);
      return;
    }
    void loadStatus();
  }, [status, loadStatus, router]);

  async function acceptAll() {
    if (!acceptance || acceptance.pending.length === 0 || !agreed) return;
    setBusy(true);
    setError(null);
    try {
      const documentIds = acceptance.pending.map((doc) => doc.id);
      const res = await fetch("/api/legal/accept", {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ documentIds }),
      });
      if (!res.ok) {
        const body = (await res.json()) as { error?: string };
        throw new Error(body.error ?? "Acceptance failed");
      }
      const body = (await res.json()) as {
        clientStorage?: boolean;
        pending?: LegalAcceptanceStatus["pending"];
      };
      // Always mirror to localStorage so a later persistence-on deploy can sync.
      for (const doc of acceptance.pending) {
        writeLocalAcceptance(doc.id, doc.version);
      }
      if ((body.pending?.length ?? 0) > 0 && !body.clientStorage) {
        throw new Error("Acceptance did not persist. Please try again.");
      }
      router.replace(callbackUrl);
    } catch (err) {
      setError(userFacingError(err, "legal"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-transparent text-foreground">
      <PageBrandHeader end={<ThemeToggle compact />} />

      <main className="mx-auto max-w-2xl px-6 py-12">
        {loading ? (
          <div className="flex items-center gap-2 text-[15px] text-foreground/70">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading agreements…
          </div>
        ) : (
          <div className="space-y-6">
            <div className="flex items-center gap-2 text-[13px] uppercase tracking-[0.18em] text-foreground/70">
              <ShieldCheck className="h-3.5 w-3.5" />
              Legal agreements
            </div>
            <h1 className="text-[28px] font-medium tracking-[-0.02em]">Review and accept</h1>
            <p className="text-[15px] text-foreground/70">
              Before using {BRAND_NAME}, confirm you have read and agree to the documents below.
              {role === "admin"
                ? " As a tenant administrator, you also accept the Data Processing Agreement on behalf of your organization."
                : null}
            </p>

            <p className="text-[14px] text-foreground/55">
              Signed in as {displayName} · {ROLE_LABEL[role]}
            </p>

            <ul className="space-y-3">
              {(acceptance?.pending ?? []).map((doc) => (
                <li
                  key={doc.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-foreground/10 bg-foreground/[0.03] px-4 py-3"
                >
                  <div>
                    <div className="text-[15px] font-medium text-foreground">{doc.title}</div>
                    <div className="text-[13px] text-foreground/55">Version {doc.version}</div>
                  </div>
                  <Link
                    href={doc.href}
                    target="_blank"
                    className="inline-flex items-center gap-1 text-[14px] text-foreground/80 hover:text-foreground"
                  >
                    Read <ExternalLink className="h-3.5 w-3.5" />
                  </Link>
                </li>
              ))}
            </ul>

            <label className="flex items-start gap-3 text-[14px] leading-relaxed text-foreground/80">
              <input
                type="checkbox"
                className="mt-1"
                checked={agreed}
                onChange={(e) => setAgreed(e.target.checked)}
              />
              <span>
                I have read and agree to the{" "}
                {acceptance?.pending.map((d) => d.title).join(", ") || "listed documents"} on
                behalf of myself
                {role === "admin" ? " and my organization (DPA)" : ""}.
              </span>
            </label>

            {error && (
              <p className="rounded-md border border-red-500/30 bg-red-500/[0.08] px-3 py-2 text-[14px] text-red-100/90">
                {error}
              </p>
            )}

            <button
              type="button"
              disabled={busy || !agreed || (acceptance?.pending.length ?? 0) === 0}
              onClick={() => void acceptAll()}
              className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-primary px-4 py-2.5 text-[15px] font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Accept and continue
            </button>

            <LegalFooterLinks />
          </div>
        )}
      </main>
    </div>
  );
}
