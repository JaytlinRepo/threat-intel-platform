"use client";

import { useMemo, useState } from "react";
import { isPersistenceEnabledClient } from "@/lib/persistence/config";
import {
  createPersonalApiKeyPersistenceAction,
  revokePersonalApiKeyPersistenceAction,
} from "@/lib/api/personal-api-key-actions";
import { useStore } from "@/lib/store";
import { useCurrentUser } from "@/components/profile/use-current-user";
import { ProfileOneTimeSecretReveal } from "@/components/profile/one-time-secret-reveal";
import type { PersonalApiKey, Role } from "@/lib/types";
import { relativeTime } from "@/lib/utils";
import { SecretCredentialField } from "@/components/integrations/secret-credential-field";
import { TooltipInfo } from "@/components/ui/tooltip-info";
import { PlusCircle, ShieldOff } from "lucide-react";
import { cn } from "@/lib/utils";

type TokenKind = PersonalApiKey["kind"];

/** MCP / REST both live on the origin the app is served from. */
function endpointUrl(path: string): string {
  const origin =
    typeof window !== "undefined" ? window.location.origin : "https://intellescope.io";
  return `${origin}${path}`;
}

export default function IntegrationsPage() {
  const currentUserId = useStore((s) => s.currentUserId);
  const user = useCurrentUser();
  const keys = useStore((s) => s.personalApiKeys);
  const persistenceOn = isPersistenceEnabledClient();

  const [tab, setTab] = useState<TokenKind>("mcp");

  const mine = useMemo(
    () => keys.filter((k) => k.userId === currentUserId),
    [keys, currentUserId]
  );

  if (!user) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center text-[14px] text-foreground/70">
        Loading account…
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <header className="space-y-1">
        <div className="flex items-center gap-2">
          <h2 className="text-[18px] font-medium tracking-tight text-foreground">
            Integrations
          </h2>
          <TooltipInfo>
            Connect agents and scripts to your platform workspace. MCP and REST API use
            separate tokens — a token minted for one surface is rejected on the other.
          </TooltipInfo>
        </div>
        <p className="max-w-2xl text-[13px] text-foreground/70">
          Two access surfaces, two independent token stores. MCP tokens connect an AI
          agent to the Platform MCP; API tokens authenticate scripts against the read-only
          REST API. They never share a key.
        </p>
      </header>

      <div className="inline-flex rounded-full border border-foreground/12 bg-foreground/[0.03] p-0.5 text-[13px]">
        {(["mcp", "api"] as const).map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={cn(
              "rounded-full px-4 py-1.5 font-medium transition-colors",
              tab === k
                ? "bg-gradient-to-b from-[hsl(var(--brand-magenta)/0.14)] to-[hsl(var(--brand-cyan)/0.07)] text-foreground ring-1 ring-inset ring-foreground/[0.08]"
                : "text-foreground/65 hover:text-foreground"
            )}
          >
            {k === "mcp" ? "MCP" : "API"}
          </button>
        ))}
      </div>

      {tab === "mcp" ? (
        <TokenPanel
          kind="mcp"
          role={user.role}
          persistenceOn={persistenceOn}
          currentUserId={currentUserId}
          tokens={mine.filter((k) => k.kind === "mcp")}
          heading="Platform MCP"
          endpointLabel="MCP endpoint"
          endpoint={endpointUrl("/api/enterprise/mcp")}
          blurb={
            <>
              Connect an AI agent (Claude Desktop, claude.ai) to your platform workspace.
              Add the endpoint as an MCP server with{" "}
              <code className="mx-1 rounded bg-foreground/5 px-1 py-0.5 text-[12px]">
                Authorization: Bearer &lt;mcp-token&gt;
              </code>
              , or connect via OAuth. See{" "}
              <a
                href="/docs/mcp"
                className="underline decoration-foreground/30 underline-offset-2 hover:decoration-foreground"
              >
                the MCP docs
              </a>
              .
            </>
          }
          emptyLabel="No MCP tokens yet. Create one to connect an agent to the Platform MCP."
        />
      ) : (
        <TokenPanel
          kind="api"
          role={user.role}
          persistenceOn={persistenceOn}
          currentUserId={currentUserId}
          tokens={mine.filter((k) => k.kind === "api")}
          heading="REST API — read-only"
          endpointLabel="Base URL"
          endpoint={endpointUrl("/api/v1")}
          blurb={
            persistenceOn ? (
              <>
                Use Bearer auth against{" "}
                <code className="mx-1 rounded bg-foreground/5 px-1 py-0.5 text-[12px]">
                  GET /api/v1/indicators
                </code>
                ,{" "}
                <code className="mx-1 rounded bg-foreground/5 px-1 py-0.5 text-[12px]">
                  /api/v1/indicators/:id
                </code>
                , and{" "}
                <code className="mx-1 rounded bg-foreground/5 px-1 py-0.5 text-[12px]">
                  /api/v1/audit
                </code>
                . Tokens inherit your user permissions.
              </>
            ) : (
              <>
                Create and revoke tokens here today. Programmatic access ships when
                persistence is enabled on the server (
                <code className="mx-1 rounded bg-foreground/5 px-1 py-0.5 text-[12px]">
                  DATABASE_URL
                </code>
                ).
              </>
            )
          }
          emptyLabel="No API tokens yet. Create one for scripts that call the REST API on your behalf."
        />
      )}
    </div>
  );
}

function TokenPanel({
  kind,
  role,
  persistenceOn,
  currentUserId,
  tokens,
  heading,
  endpointLabel,
  endpoint,
  blurb,
  emptyLabel,
}: {
  kind: TokenKind;
  role: Role;
  persistenceOn: boolean;
  currentUserId: string;
  tokens: PersonalApiKey[];
  heading: string;
  endpointLabel: string;
  endpoint: string;
  blurb: React.ReactNode;
  emptyLabel: string;
}) {
  const addPersonalApiKey = useStore((s) => s.addPersonalApiKey);
  const revokePersonalApiKey = useStore((s) => s.revokePersonalApiKey);

  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState("");
  const [justCreated, setJustCreated] = useState<{ id: string; secret: string } | null>(
    null
  );

  const active = tokens.filter((k) => k.status === "active");
  const revoked = tokens.filter((k) => k.status === "revoked");
  const kindLabel = kind === "mcp" ? "MCP token" : "API token";

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;

    if (persistenceOn) {
      const created = await createPersonalApiKeyPersistenceAction({
        actorId: currentUserId,
        role,
        name: name.trim(),
        kind,
      });
      if (created) {
        addPersonalApiKey({ name: name.trim(), kind, key: created.key });
        setJustCreated({ id: created.key.id, secret: created.secret });
      }
    } else {
      const { key, secret } = addPersonalApiKey({ name: name.trim(), kind });
      setJustCreated({ id: key.id, secret });
    }

    setName("");
    setShowForm(false);
  }

  async function handleRevoke(id: string) {
    if (persistenceOn) {
      await revokePersonalApiKeyPersistenceAction({
        actorId: currentUserId,
        role,
        keyId: id,
      });
    }
    revokePersonalApiKey(id);
  }

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-amber-300/25 bg-amber-300/5 px-5 py-4">
        <p className="text-[14px] font-medium text-amber-950 dark:text-amber-100/95">
          {heading}
        </p>
        <p className="mt-1.5 max-w-2xl text-[13px] text-foreground/75">{blurb}</p>
        <div className="mt-3 max-w-xl">
          <SecretCredentialField
            label={endpointLabel}
            value={endpoint}
            onChange={() => {}}
            kind="text"
            readOnly
          />
        </div>
      </div>

      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex items-center gap-2">
            <h3 className="text-[15px] font-medium text-foreground">
              Your {kindLabel}s
            </h3>
            <TooltipInfo>
              {kind === "mcp"
                ? "MCP tokens authenticate agents on the Platform MCP endpoint only — they are rejected on the REST API."
                : "API tokens authenticate the REST API only — they are rejected on the MCP endpoint. They inherit your user permissions and are audit-logged under your identity."}
            </TooltipInfo>
          </div>
          {!showForm && (
            <button
              type="button"
              onClick={() => setShowForm(true)}
              className="inline-flex items-center gap-2 rounded-full border border-foreground/30 px-4 py-1.5 text-[14px] font-medium text-foreground transition-colors hover:border-foreground/60"
            >
              <PlusCircle className="h-3.5 w-3.5" />
              Create {kindLabel}
            </button>
          )}
        </div>

        {justCreated && (
          <ProfileOneTimeSecretReveal
            title={`${kindLabel} created — copy it now`}
            description="This is the only time the full secret is shown. Store it in your password manager or secrets vault."
            secret={justCreated.secret}
            secretLabel={`New ${kindLabel}`}
            onDismiss={() => setJustCreated(null)}
          />
        )}

        {showForm && (
          <form
            onSubmit={handleCreate}
            className="rounded-xl border border-foreground/10 bg-card p-5 space-y-4"
          >
            <h4 className="text-[15px] font-medium text-foreground">
              Create {kindLabel}
            </h4>
            <div>
              <label className="text-[12px] uppercase tracking-widest text-foreground/70">
                Label
              </label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={
                  kind === "mcp" ? "e.g., Claude Desktop" : "e.g., local triage script"
                }
                className="mt-1 block w-full max-w-md rounded-md border border-foreground/10 bg-foreground/[0.05] dark:bg-black/30 px-2.5 py-1.5 text-[14px] text-foreground placeholder:text-foreground/60 focus:border-foreground/30 focus:outline-none"
                required
              />
              <p className="mt-1.5 text-[13px] text-foreground/65">
                A short name so you remember what this token is for.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="submit"
                className="rounded-md bg-primary px-4 py-1.5 text-[14px] font-medium text-primary-foreground hover:bg-primary/90"
              >
                Create {kindLabel}
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowForm(false);
                  setName("");
                }}
                className="rounded-md border border-foreground/15 px-4 py-1.5 text-[14px] text-foreground/80 hover:bg-foreground/[0.04]"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        <div className="space-y-3">
          <h4 className="text-[12px] uppercase tracking-[0.18em] text-foreground/70">
            Active · {active.length}
          </h4>
          {active.length === 0 ? (
            <div className="rounded-xl border border-dashed border-foreground/15 bg-foreground/[0.02] px-6 py-10 text-center text-[14px] text-foreground/70">
              {emptyLabel}
            </div>
          ) : (
            <ul className="divide-y divide-foreground/[0.06] rounded-xl border border-foreground/10 bg-card">
              {active.map((k) => (
                <KeyRow key={k.id} apiKey={k} onRevoke={() => void handleRevoke(k.id)} />
              ))}
            </ul>
          )}
        </div>

        {revoked.length > 0 && (
          <div className="space-y-3">
            <h4 className="text-[12px] uppercase tracking-[0.18em] text-foreground/70">
              Revoked · {revoked.length}
            </h4>
            <ul className="divide-y divide-foreground/[0.06] rounded-xl border border-foreground/10 bg-card opacity-70">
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
        <div className="text-[15px] font-medium text-foreground">{apiKey.name}</div>
        <div className="mt-2 max-w-md">
          <SecretCredentialField
            label="Token prefix"
            value={apiKey.prefix}
            onChange={() => {}}
            kind="secret"
            readOnly
          />
        </div>
        <div className="mt-1 text-[12px] text-foreground/55">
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
          className="inline-flex items-center gap-1.5 rounded-md border border-red-300/30 px-3 py-1.5 text-[13px] text-red-700 dark:text-red-200/90 hover:bg-red-300/5"
        >
          <ShieldOff className="h-3.5 w-3.5" />
          Revoke
        </button>
      )}
    </li>
  );
}
