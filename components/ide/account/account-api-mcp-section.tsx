"use client";

import { useCallback, useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { Loader2, PlusCircle, ShieldOff, Unplug } from "lucide-react";
import {
  ideAuthorizeLookupApiTokenAction,
  ideListLookupApiTokensAction,
  ideRevokeLookupApiTokenAction,
  ideListConnectedAppsAction,
  ideRevokeConnectedAppAction,
} from "@/lib/ide/lookup-api-token-actions";
import type { ConnectedApp } from "@/lib/persistence/repositories/oauth";
import {
  normalizeIdePlan,
  planAllowsLookupApiAccess,
} from "@/lib/ide/plans";
import { isPersistenceEnabledClient } from "@/lib/persistence/config";
import type { PersonalApiKey } from "@/lib/types";
import { relativeTime } from "@/lib/utils";
import Link from "next/link";
import {
  buildLookupLoginUrl,
  LOOKUP_ACCOUNT_USAGE_PATH,
  LOOKUP_BILLING_PAY_PATH,
} from "@/lib/lookup-product";

const inputClass =
  "w-full rounded-md border border-foreground/10 bg-foreground/[0.02] px-3 py-2 text-[13px] text-foreground placeholder:text-foreground/35 focus:outline-none focus:border-foreground/25";

function mcpEndpointUrl(): string {
  if (typeof window === "undefined") return "/api/lookup/mcp";
  return `${window.location.origin}/api/lookup/mcp`;
}

function bulkHttpEndpointUrl(): string {
  if (typeof window === "undefined") return "/api/lookup/bulk";
  return `${window.location.origin}/api/lookup/bulk`;
}

export function AccountApiMcpSection() {
  const { data: session, status } = useSession();
  const persistenceOn = isPersistenceEnabledClient();
  const [keys, setKeys] = useState<PersonalApiKey[] | null>(null);
  const [apps, setApps] = useState<ConnectedApp[] | null>(null);
  const [name, setName] = useState("");
  const [authorizeRemoteAccess, setAuthorizeRemoteAccess] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [justCreated, setJustCreated] = useState<string | null>(null);

  const signedIn = status === "authenticated" && Boolean(session?.userId);
  const plan = normalizeIdePlan(session?.idePlan);
  const apiAllowed = planAllowsLookupApiAccess(plan);

  const reload = useCallback(async () => {
    if (!signedIn || !persistenceOn) {
      setKeys([]);
      setApps([]);
      return;
    }
    const [rows, connected] = await Promise.all([
      ideListLookupApiTokensAction(),
      ideListConnectedAppsAction().catch(() => [] as ConnectedApp[]),
    ]);
    setKeys(rows);
    setApps(connected);
  }, [signedIn, persistenceOn]);

  useEffect(() => {
    void reload().catch(() => {
      setKeys([]);
      setApps([]);
    });
  }, [reload]);

  async function createKey(event: React.FormEvent) {
    event.preventDefault();
    if (!signedIn || !name.trim() || !apiAllowed) return;
    setBusy(true);
    setError(null);
    setJustCreated(null);
    try {
      const created = await ideAuthorizeLookupApiTokenAction({
        name: name.trim(),
        authorizeRemoteAccess,
      });
      setJustCreated(created.secret);
      setName("");
      setAuthorizeRemoteAccess(false);
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create token");
    } finally {
      setBusy(false);
    }
  }

  async function revokeKey(keyId: string) {
    if (!signedIn) return;
    setBusy(true);
    setError(null);
    try {
      await ideRevokeLookupApiTokenAction(keyId);
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not revoke token");
    } finally {
      setBusy(false);
    }
  }

  async function disconnectApp(clientId: string) {
    if (!signedIn) return;
    setBusy(true);
    setError(null);
    try {
      await ideRevokeConnectedAppAction(clientId);
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not disconnect app");
    } finally {
      setBusy(false);
    }
  }

  const active = (keys ?? []).filter((key) => key.status === "active");
  const connectedApps = apps ?? [];
  const endpoint = mcpEndpointUrl();
  const bulkEndpoint = bulkHttpEndpointUrl();

  if (status === "loading") {
    return (
      <p className="text-[14px] text-foreground/65">Checking your Lookup account…</p>
    );
  }

  if (!signedIn) {
    return (
      <section className="rounded-xl border border-foreground/10 p-4 space-y-3">
        <h2 className="text-[15px] font-medium text-foreground">Authorization required</h2>
        <p className="text-[13px] leading-relaxed text-foreground/70">
          Remote MCP only works after a Lookup account holder signs in and authorizes access.
          Sign in (or create an account), then return here to issue a token. API access requires
          Analyst.
        </p>
        <div className="flex flex-wrap gap-3">
          <Link
            href={buildLookupLoginUrl("/lookup/account/connections?section=api")}
            className="inline-flex items-center rounded-md border border-foreground/15 bg-foreground/[0.06] dark:bg-black/40 px-3 py-2 text-[13px] text-foreground hover:bg-foreground/[0.1]"
          >
            Sign in to authorize
          </Link>
          <Link
            href="/signup"
            className="inline-flex items-center rounded-md px-3 py-2 text-[13px] text-foreground/75 underline hover:text-foreground"
          >
            Create a Lookup account
          </Link>
        </div>
      </section>
    );
  }

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-foreground/10 p-4 space-y-3">
        <h2 className="text-[15px] font-medium text-foreground">Lookup MCP server</h2>
        <p className="text-[13px] leading-relaxed text-foreground/70">
          Connect any remote MCP client to research indicators with your Lookup account.
          API &amp; MCP access is available on <strong className="font-medium text-foreground">Pro and Max</strong>{" "}
          only; Free stays in the web app. On paid plans, daily limits still apply exactly as they
          do in Lookup. Clients must present a token you authorize below — anonymous access is
          rejected.
        </p>
        <div className="rounded-md border border-foreground/10 bg-black/30 px-3 py-2 font-mono text-[12px] text-foreground/85 break-all">
          {endpoint}
        </div>
        <p className="text-[13px] leading-relaxed text-foreground/70">
          Scripts can POST a list of up to 100 indicators (not saved) at:
        </p>
        <div className="rounded-md border border-foreground/10 bg-black/30 px-3 py-2 font-mono text-[12px] text-foreground/85 break-all">
          {bulkEndpoint}
        </div>
        <p className="text-[13px] text-foreground/65">
          Full setup guide:{" "}
          <Link href="/docs/mcp" className="underline hover:text-foreground">
            Remote MCP docs
          </Link>
          .
        </p>
      </section>

      {connectedApps.length > 0 ? (
        <section className="rounded-xl border border-foreground/10 p-4 space-y-3">
          <h2 className="text-[15px] font-medium text-foreground">Connected apps</h2>
          <p className="text-[13px] leading-relaxed text-foreground/70">
            Apps you connected over OAuth (Claude Desktop, Claude.ai, and other MCP clients). Each
            runs lookups as you, subject to your plan’s daily limits. Disconnect to revoke access
            immediately.
          </p>
          <ul className="divide-y divide-foreground/[0.06] rounded-lg border border-foreground/10">
            {connectedApps.map((app) => (
              <li
                key={app.clientId}
                className="flex flex-wrap items-center justify-between gap-3 px-3 py-3"
              >
                <div className="min-w-0">
                  <div className="text-[14px] text-foreground">
                    {app.clientName?.trim() || "Unnamed app"}
                  </div>
                  <div className="mt-0.5 text-[12px] text-foreground/55">
                    connected {relativeTime(app.connectedAt)}
                    {app.lastUsedAt ? ` · last used ${relativeTime(app.lastUsedAt)}` : ""}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void disconnectApp(app.clientId)}
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[12px] text-foreground/65 hover:bg-foreground/[0.06] hover:text-foreground"
                >
                  <Unplug className="h-3.5 w-3.5" />
                  Disconnect
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {!apiAllowed ? (
        <section className="rounded-xl border border-foreground/10 p-4 space-y-3">
          <h2 className="text-[15px] font-medium text-foreground">Analyst required</h2>
          <p className="text-[13px] leading-relaxed text-foreground/70">
            Personal API tokens and remote MCP are included with Analyst. Your current plan is{" "}
            <strong className="font-medium text-foreground">Free</strong>. Upgrade to authorize
            remote clients.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link
              href={LOOKUP_BILLING_PAY_PATH}
              className="inline-flex items-center rounded-md border border-foreground/15 bg-foreground/[0.06] dark:bg-black/40 px-3 py-2 text-[13px] text-foreground hover:bg-foreground/[0.1]"
            >
              Upgrade to Analyst
            </Link>
            <Link
              href={LOOKUP_ACCOUNT_USAGE_PATH}
              className="inline-flex items-center rounded-md px-3 py-2 text-[13px] text-foreground/75 underline hover:text-foreground"
            >
              View usage
            </Link>
          </div>
          {active.length > 0 ? (
            <div className="space-y-2 pt-2 border-t border-foreground/10">
              <p className="text-[13px] text-foreground/65">
                Existing tokens are inactive on Free — revoke them here, or upgrade to use them
                again.
              </p>
              <ul className="divide-y divide-foreground/[0.06] rounded-lg border border-foreground/10">
                {active.map((key) => (
                  <li
                    key={key.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-3 py-3"
                  >
                    <div className="min-w-0">
                      <div className="text-[14px] text-foreground">{key.name}</div>
                      <div className="mt-0.5 font-mono text-[12px] text-foreground/55">
                        {key.prefix} · authorized {relativeTime(key.createdAt)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void revokeKey(key.id)}
                      disabled={busy}
                      className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[12px] text-foreground/65 hover:bg-foreground/[0.06] hover:text-foreground"
                    >
                      <ShieldOff className="h-3.5 w-3.5" />
                      Revoke
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {error ? <p className="text-[13px] text-red-700 dark:text-red-300/90">{error}</p> : null}
        </section>
      ) : (
        <section className="rounded-xl border border-foreground/10 p-4 space-y-4">
          <h2 className="text-[15px] font-medium text-foreground">Authorize access</h2>
          <p className="text-[13px] leading-relaxed text-foreground/70">
            Creating a token is an authorization step: you allow remote MCP clients that present the
            secret to act as your Lookup account. Lookups, refreshes, and reports still consume your
            plan’s daily limits. Revoke a token at any time to withdraw access.
          </p>

          {!persistenceOn ? (
            <p className="text-[13px] text-foreground/65">
              API tokens require a configured database environment.
            </p>
          ) : (
            <>
              <form onSubmit={createKey} className="space-y-3">
                <div className="space-y-1.5">
                  <label className="text-[12px] text-foreground/60" htmlFor="lookup-api-key-name">
                    Token name
                  </label>
                  <input
                    id="lookup-api-key-name"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    placeholder="Remote MCP client"
                    className={inputClass}
                  />
                </div>
                <label className="flex items-start gap-2.5 text-[13px] leading-relaxed text-foreground/75">
                  <input
                    type="checkbox"
                    checked={authorizeRemoteAccess}
                    onChange={(event) => setAuthorizeRemoteAccess(event.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-foreground/20 bg-transparent"
                  />
                  <span>
                    I authorize remote MCP clients that use this token to access my Lookup account,
                    subject to my plan tier and daily usage limits. I understand I can revoke this
                    authorization later.
                  </span>
                </label>
                <button
                  type="submit"
                  disabled={busy || !name.trim() || !authorizeRemoteAccess}
                  className="inline-flex items-center justify-center gap-1.5 rounded-md border border-foreground/15 bg-foreground/[0.06] dark:bg-black/40 px-3 py-2 text-[13px] text-foreground hover:bg-foreground/[0.1] disabled:opacity-50"
                >
                  {busy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <PlusCircle className="h-3.5 w-3.5" />
                  )}
                  Authorize &amp; create token
                </button>
              </form>

              {justCreated ? (
                <div className="rounded-md border border-foreground/15 bg-black/40 p-3 space-y-2">
                  <p className="text-[13px] text-foreground/80">
                    Copy this secret now — it won’t be shown again. Treat it like a password for your
                    Lookup account.
                  </p>
                  <code className="block break-all font-mono text-[12px] text-foreground">
                    {justCreated}
                  </code>
                </div>
              ) : null}

              {error ? <p className="text-[13px] text-red-700 dark:text-red-300/90">{error}</p> : null}

              {keys === null ? (
                <p className="text-[13px] text-foreground/60">Loading tokens…</p>
              ) : active.length === 0 ? (
                <p className="text-[13px] text-foreground/60">
                  No authorized tokens yet. Authorize access above to connect a remote MCP client.
                </p>
              ) : (
                <ul className="divide-y divide-foreground/[0.06] rounded-lg border border-foreground/10">
                  {active.map((key) => (
                    <li
                      key={key.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-3 py-3"
                    >
                      <div className="min-w-0">
                        <div className="text-[14px] text-foreground">{key.name}</div>
                        <div className="mt-0.5 font-mono text-[12px] text-foreground/55">
                          {key.prefix} · authorized {relativeTime(key.createdAt)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void revokeKey(key.id)}
                        disabled={busy}
                        className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[12px] text-foreground/65 hover:bg-foreground/[0.06] hover:text-foreground"
                      >
                        <ShieldOff className="h-3.5 w-3.5" />
                        Revoke
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </section>
      )}
    </div>
  );
}
