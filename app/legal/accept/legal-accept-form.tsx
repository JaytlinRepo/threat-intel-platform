"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useSession } from "next-auth/react";
import { ExternalLink, Loader2, ShieldCheck } from "lucide-react";
import { LegalFooterLinks } from "@/components/legal/legal-document";
import {
  pendingDocumentsForRole,
  writeLocalAcceptance,
  type LegalAcceptanceStatus,
} from "@/lib/legal/acceptance-status";
import { useStore } from "@/lib/store";
import { ROLE_LABEL } from "@/lib/rbac";

function readLocalAcceptances() {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem("tip:legal-acceptance:v1");
    return raw ? (JSON.parse(raw) as Array<{ documentId: string; documentVersion: string }>) : [];
  } catch {
    return [];
  }
}

function resolvePending(body: LegalAcceptanceStatus, role: "user" | "admin") {
  if (!body.clientStorage) return body.pending;
  const local = readLocalAcceptances();
  return pendingDocumentsForRole(role, local, local);
}

export function LegalAcceptForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { status } = useSession();
  const currentUserId = useStore((s) => s.currentUserId);
  const users = useStore((s) => s.users);
  const user = users.find((u) => u.id === currentUserId);

  const callbackUrl = searchParams.get("callbackUrl") || "/home";
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [acceptance, setAcceptance] = useState<LegalAcceptanceStatus | null>(null);
  const [error, setError] = useState<string | null>(null);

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
      const role = user?.role ?? "user";
      const pending = resolvePending(body, role);
      setAcceptance({ ...body, pending });
      if (pending.length === 0) router.replace(callbackUrl);
    } catch {
      setError("Could not load legal acceptance status.");
    } finally {
      setLoading(false);
    }
  }, [router, callbackUrl, user?.role]);

  useEffect(() => {
    if (status === "unauthenticated" && !user) return;
    void loadStatus();
  }, [status, user, loadStatus]);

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
      const body = (await res.json()) as { clientStorage?: boolean };
      if (body.clientStorage) {
        for (const doc of acceptance.pending) {
          writeLocalAcceptance(doc.id, doc.version);
        }
      }
      router.replace(callbackUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Acceptance failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#0F1523] text-[#D6D8D8]">
      <header className="border-b border-white/10">
        <div className="mx-auto flex h-[72px] max-w-2xl items-center px-6">
          <Link href="/" className="text-[15px] font-semibold tracking-[0.04em]">
            THREATGRID
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-6 py-12">
        {loading ? (
          <div className="flex items-center gap-2 text-[15px] text-[#D6D8D8]/70">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading agreements…
          </div>
        ) : (
          <div className="space-y-6">
            <div className="flex items-center gap-2 text-[13px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
              <ShieldCheck className="h-3.5 w-3.5" />
              Legal agreements
            </div>
            <h1 className="text-[28px] font-medium tracking-[-0.02em]">Review and accept</h1>
            <p className="text-[15px] text-[#D6D8D8]/70">
              Before using ThreatGrid, confirm you have read and agree to the documents below.
              {user?.role === "admin"
                ? " As a tenant administrator, you also accept the Data Processing Agreement on behalf of your organization."
                : null}
            </p>

            {user && (
              <p className="text-[14px] text-[#D6D8D8]/55">
                Signed in as {user.fullName} · {ROLE_LABEL[user.role]}
              </p>
            )}

            <ul className="space-y-3">
              {(acceptance?.pending ?? []).map((doc) => (
                <li
                  key={doc.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-white/[0.03] px-4 py-3"
                >
                  <div>
                    <div className="text-[15px] font-medium text-[#D6D8D8]">{doc.title}</div>
                    <div className="text-[13px] text-[#D6D8D8]/55">Version {doc.version}</div>
                  </div>
                  <Link
                    href={doc.href}
                    target="_blank"
                    className="inline-flex items-center gap-1 text-[14px] text-[#D6D8D8]/80 hover:text-[#D6D8D8]"
                  >
                    Read <ExternalLink className="h-3.5 w-3.5" />
                  </Link>
                </li>
              ))}
            </ul>

            <label className="flex items-start gap-3 text-[14px] leading-relaxed text-[#D6D8D8]/80">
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
                {user?.role === "admin" ? " and my organization (DPA)" : ""}.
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
              className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-[#D6D8D8] px-4 py-2.5 text-[15px] font-medium text-[#0F1523] hover:bg-white disabled:opacity-60"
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
