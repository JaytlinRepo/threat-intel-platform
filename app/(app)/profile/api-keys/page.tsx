"use client";

import { useMemo, useState } from "react";
import { isPersistenceEnabledClient } from "@/lib/persistence/config";
import {
  createPersonalApiKeyPersistenceAction,
  revokePersonalApiKeyPersistenceAction,
} from "@/lib/api/personal-api-key-actions";
import { useStore } from "@/lib/store";
import type { PersonalApiKey } from "@/lib/types";
import { relativeTime } from "@/lib/utils";
import { SecretCredentialField } from "@/components/integrations/secret-credential-field";
import { CheckCircle2, Copy, PlusCircle, ShieldOff } from "lucide-react";

export default function ApiKeysPage() {
  const currentUserId = useStore((s) => s.currentUserId);
  const user = useStore((s) => s.users.find((u) => u.id === s.currentUserId)!);
  const keys = useStore((s) => s.personalApiKeys);
  const addPersonalApiKey = useStore((s) => s.addPersonalApiKey);
  const revokePersonalApiKey = useStore((s) => s.revokePersonalApiKey);
  const persistenceOn = isPersistenceEnabledClient();

  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState("");
  const [justCreated, setJustCreated] = useState<{ id: string; secret: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const mine = useMemo(
    () => keys.filter((k) => k.userId === currentUserId),
    [keys, currentUserId]
  );

  const active = mine.filter((k) => k.status === "active");
  const revoked = mine.filter((k) => k.status === "revoked");

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;

    if (persistenceOn) {
      const created = await createPersonalApiKeyPersistenceAction({
        actorId: currentUserId,
        role: user.role,
        name: name.trim(),
      });
      if (created) {
        addPersonalApiKey({ name: name.trim(), key: created.key });
        setJustCreated({ id: created.key.id, secret: created.secret });
      }
    } else {
      const { key, secret } = addPersonalApiKey({ name: name.trim() });
      setJustCreated({ id: key.id, secret });
    }

    setName("");
    setShowForm(false);
    setCopied(false);
  }

  async function handleRevoke(id: string) {
    if (persistenceOn) {
      await revokePersonalApiKeyPersistenceAction({
        actorId: currentUserId,
        role: user.role,
        keyId: id,
      });
    }
    revokePersonalApiKey(id);
  }

  async function copySecret(secret: string) {
    try {
      await navigator.clipboard.writeText(secret);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard unavailable */
    }
  }

  return (
    <div className="space-y-8">
      <header>
        <h2 className="text-[18px] font-medium tracking-tight text-[#D6D8D8]">
          Personal API tokens
        </h2>
        <p className="mt-1 max-w-2xl text-[15px] text-[#D6D8D8]/70">
          Personal tokens for scripting against the platform API — submitting indicators,
          querying inventory, or automating triage. Vendor enrichment does not require keys here;
          connect environment sources like Splunk under Connectors instead.
        </p>
      </header>

      <div className="rounded-xl border border-amber-300/25 bg-amber-300/5 px-5 py-4">
        <p className="text-[14px] font-medium text-amber-100/95">
          {persistenceOn ? "REST API — read-only" : "REST API — coming soon"}
        </p>
        <p className="mt-1.5 max-w-2xl text-[13px] text-[#D6D8D8]/75">
          {persistenceOn ? (
            <>
              Use Bearer auth against{" "}
              <code className="mx-1 rounded bg-white/5 px-1 py-0.5 text-[12px]">
                GET /api/v1/indicators
              </code>{" "}
              and{" "}
              <code className="mx-1 rounded bg-white/5 px-1 py-0.5 text-[12px]">
                GET /api/v1/indicators/:id
              </code>{" "}
              and{" "}
              <code className="mx-1 rounded bg-white/5 px-1 py-0.5 text-[12px]">
                GET /api/v1/audit
              </code>
              . Keys inherit your user permissions.
            </>
          ) : (
            <>
              You can create and revoke tokens here today. Programmatic access ships when
              persistence is enabled on the server (
              <code className="mx-1 rounded bg-white/5 px-1 py-0.5 text-[12px]">DATABASE_URL</code>
              ).
            </>
          )}
        </p>
      </div>

      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h3 className="text-[15px] font-medium text-[#D6D8D8]">Your API keys</h3>
            <p className="mt-1 max-w-xl text-[14px] text-[#D6D8D8]/65">
              Keys inherit your user permissions and are audit-logged under your identity.
            </p>
          </div>
          {!showForm && (
            <button
              type="button"
              onClick={() => setShowForm(true)}
              className="inline-flex items-center gap-2 rounded-full border border-[#D6D8D8]/30 px-4 py-1.5 text-[14px] font-medium text-[#D6D8D8] transition-colors hover:border-[#D6D8D8]/60"
            >
              <PlusCircle className="h-3.5 w-3.5" />
              Create key
            </button>
          )}
        </div>

        {justCreated && (
          <div className="rounded-xl border border-emerald-300/30 bg-emerald-300/5 p-5">
            <div className="flex items-center gap-2 text-[14px] font-medium text-emerald-200">
              <CheckCircle2 className="h-4 w-4" />
              Key created — copy it now
            </div>
            <p className="mt-2 text-[13px] text-[#D6D8D8]/80">
              This is the only time the full secret is shown. Store it in your password manager or
              secrets vault.
            </p>
            <div className="mt-3 flex flex-wrap items-end gap-2">
              <div className="min-w-[min(100%,20rem)] flex-1">
                <SecretCredentialField
                  label="New key"
                  value={justCreated.secret}
                  onChange={() => {}}
                  kind="secret"
                  readOnly
                />
              </div>
              <button
                type="button"
                onClick={() => copySecret(justCreated.secret)}
                className="inline-flex items-center gap-1.5 rounded-md border border-white/15 px-3 py-1.5 text-[13px] text-[#D6D8D8] hover:bg-white/[0.04]"
              >
                <Copy className="h-3.5 w-3.5" />
                {copied ? "Copied" : "Copy"}
              </button>
              <button
                type="button"
                onClick={() => setJustCreated(null)}
                className="text-[13px] text-[#D6D8D8]/60 hover:text-[#D6D8D8]"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {showForm && (
          <form
            onSubmit={handleCreate}
            className="rounded-xl border border-white/10 bg-card p-5 space-y-4"
          >
            <h4 className="text-[15px] font-medium text-[#D6D8D8]">Create API key</h4>
            <div>
              <label className="text-[12px] uppercase tracking-widest text-[#D6D8D8]/70">
                Label
              </label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., local triage script"
                className="mt-1 block w-full max-w-md rounded-md border border-white/10 bg-black/30 px-2.5 py-1.5 text-[14px] text-[#D6D8D8] placeholder:text-[#D6D8D8]/55 focus:border-white/30 focus:outline-none"
                required
              />
              <p className="mt-1.5 text-[13px] text-[#D6D8D8]/65">
                A short name so you remember what this key is for.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="submit"
                className="rounded-md bg-[#D6D8D8] px-4 py-1.5 text-[14px] font-medium text-[#0F1523] hover:bg-white"
              >
                Create key
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowForm(false);
                  setName("");
                }}
                className="rounded-md border border-white/15 px-4 py-1.5 text-[14px] text-[#D6D8D8]/80 hover:bg-white/[0.04]"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        <div className="space-y-3">
          <h4 className="text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
            Active · {active.length}
          </h4>
          {active.length === 0 ? (
            <div className="rounded-xl border border-dashed border-white/15 bg-white/[0.02] px-6 py-10 text-center text-[14px] text-[#D6D8D8]/70">
              No API keys yet. Create one for scripts that call the platform on your behalf.
            </div>
          ) : (
            <ul className="divide-y divide-white/[0.06] rounded-xl border border-white/10 bg-card">
              {active.map((k) => (
                <KeyRow key={k.id} apiKey={k} onRevoke={() => void handleRevoke(k.id)} />
              ))}
            </ul>
          )}
        </div>

        {revoked.length > 0 && (
          <div className="space-y-3">
            <h4 className="text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
              Revoked · {revoked.length}
            </h4>
            <ul className="divide-y divide-white/[0.06] rounded-xl border border-white/10 bg-card opacity-70">
              {revoked.map((k) => (
                <KeyRow key={k.id} apiKey={k} revoked />
              ))}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
}

function KeyRow({
  apiKey,
  onRevoke,
  revoked,
}: {
  apiKey: PersonalApiKey;
  onRevoke?: () => void;
  revoked?: boolean;
}) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
      <div className="min-w-0 flex-1">
        <div className="text-[15px] font-medium text-[#D6D8D8]">{apiKey.name}</div>
        <div className="mt-2 max-w-md">
          <SecretCredentialField
            label="Key prefix"
            value={apiKey.prefix}
            onChange={() => {}}
            kind="secret"
            readOnly
          />
        </div>
        <div className="mt-1 text-[12px] text-[#D6D8D8]/55">
          Created {relativeTime(apiKey.createdAt)}
          {apiKey.lastUsedAt && (
            <>
              {" "}
              · last used {relativeTime(apiKey.lastUsedAt)}
              {apiKey.lastUsedIp && ` from ${apiKey.lastUsedIp}`}
            </>
          )}
        </div>
      </div>
      {!revoked && onRevoke && (
        <button
          type="button"
          onClick={onRevoke}
          className="inline-flex items-center gap-1.5 rounded-md border border-red-300/30 px-3 py-1.5 text-[13px] text-red-200/90 hover:bg-red-300/5"
        >
          <ShieldOff className="h-3.5 w-3.5" />
          Revoke
        </button>
      )}
    </li>
  );
}
