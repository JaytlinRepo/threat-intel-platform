"use client";

// Service principals — non-human API access. Each one carries a role scope and
// a purpose string that shows up in audit attribution so an admin can answer
// "what is this token doing?" months later.
//
// Mutations: create (inline form, mocked secret reveal), revoke (set status =
// revoked; row stays for audit). Rotation is a noop in the prototype.

import { useMemo, useState } from "react";
import { useStore } from "@/lib/store";
import type { Role, ServicePrincipal } from "@/lib/types";
import { relativeTime } from "@/lib/utils";
import {
  CheckCircle2,
  Copy,
  KeyRound,
  PlusCircle,
  ShieldOff,
  XCircle,
} from "lucide-react";

const ROLE_OPTIONS: Role[] = ["user", "admin"];

export default function ServicePrincipalsPage() {
  const principals = useStore((s) => s.servicePrincipals);
  const add = useStore((s) => s.addServicePrincipal);
  const revoke = useStore((s) => s.revokeServicePrincipal);
  const currentUserId = useStore((s) => s.currentUserId);

  const [showForm, setShowForm] = useState(false);
  const [justCreated, setJustCreated] = useState<{ id: string; secret: string } | null>(null);

  // Form state
  const [name, setName] = useState("");
  const [purpose, setPurpose] = useState("");
  const [role, setRole] = useState<Role>("user");

  const grouped = useMemo(() => {
    const active = principals.filter((p) => p.status === "active");
    const revoked = principals.filter((p) => p.status !== "active");
    return { active, revoked };
  }, [principals]);

  function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !purpose.trim()) return;
    const id = `sp_${Math.random().toString(36).slice(2, 8)}`;
    const sp: ServicePrincipal = {
      id,
      name: name.trim(),
      purpose: purpose.trim(),
      role,
      status: "active",
      createdAt: new Date().toISOString(),
      createdBy: currentUserId,
      callsLast7d: 0,
    };
    add(sp);
    // Mock secret reveal — production would return a one-time JWT or token.
    const secret = `sk_live_${Math.random().toString(36).slice(2, 12)}${Math.random()
      .toString(36)
      .slice(2, 12)}`;
    setJustCreated({ id, secret });
    setName("");
    setPurpose("");
    setRole("user");
    setShowForm(false);
  }

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-[18px] font-medium tracking-tight text-[#D6D8D8]">
            Service principals
          </h2>
          <p className="mt-1 max-w-2xl text-[15px] text-[#D6D8D8]/70">
            Non-human API access for integrations and SOAR playbooks that run without a human
            session. Every action a principal takes is audit-logged under its name — never the
            human who created it. Scope each one to the smallest role that works.
          </p>
        </div>
        {!showForm && (
          <button
            onClick={() => setShowForm(true)}
            className="inline-flex items-center gap-2 rounded-full border border-[#D6D8D8]/30 px-4 py-1.5 text-[14px] font-medium text-[#D6D8D8] transition-colors hover:border-[#D6D8D8]/60"
          >
            <PlusCircle className="h-3.5 w-3.5" />
            New principal
          </button>
        )}
      </header>

      {/* Inline create form */}
      {showForm && (
        <form onSubmit={handleCreate} className="rounded-xl border border-white/10 bg-card p-5 space-y-4">
          <h3 className="text-[15px] font-medium text-[#D6D8D8]">Create service principal</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="text-[12px] uppercase tracking-widest text-[#D6D8D8]/70">
                Name
              </label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., siem-correlator-prod"
                className="mt-1 block w-full rounded-md border border-white/10 bg-black/30 px-2.5 py-1.5 text-[14px] font-mono text-[#D6D8D8] placeholder:text-[#D6D8D8]/55 focus:border-white/30 focus:outline-none"
                required
              />
            </div>
            <div>
              <label className="text-[12px] uppercase tracking-widest text-[#D6D8D8]/70">
                Role
              </label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as Role)}
                className="mt-1 block w-full rounded-md border border-white/10 bg-black/30 px-2.5 py-1.5 text-[14px] text-[#D6D8D8] focus:border-white/30 focus:outline-none"
              >
                {ROLE_OPTIONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-2">
              <label className="text-[12px] uppercase tracking-widest text-[#D6D8D8]/70">
                Purpose
              </label>
              <input
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                placeholder="What calls this — surfaces in audit attribution."
                className="mt-1 block w-full rounded-md border border-white/10 bg-black/30 px-2.5 py-1.5 text-[14px] text-[#D6D8D8] placeholder:text-[#D6D8D8]/55 focus:border-white/30 focus:outline-none"
                required
              />
            </div>
          </div>
          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="text-[14px] text-[#D6D8D8]/70 hover:text-[#D6D8D8]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-full border border-[#D6D8D8]/30 bg-white/[0.03] px-4 py-1.5 text-[14px] font-medium text-[#D6D8D8] hover:border-[#D6D8D8]/60"
            >
              <KeyRound className="h-3 w-3" />
              Create + issue secret
            </button>
          </div>
        </form>
      )}

      {/* One-time secret reveal */}
      {justCreated && (
        <div className="rounded-xl border border-emerald-400/20 bg-emerald-400/[0.04] p-5">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-4 w-4 text-emerald-300" />
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-medium text-[#D6D8D8]">
                Secret created — copy it now
              </p>
              <p className="mt-0.5 text-[13px] text-[#D6D8D8]/70">
                This is the only time we'll display the full token. After you leave this page,
                we'll only show its hash for verification.
              </p>
              <div className="mt-3 flex items-center gap-2">
                <code className="flex-1 rounded-md border border-white/10 bg-black/40 px-3 py-2 text-[14px] font-mono text-[#D6D8D8] break-all">
                  {justCreated.secret}
                </code>
                <button
                  onClick={() => navigator.clipboard?.writeText(justCreated.secret)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-white/15 px-2.5 py-2 text-[13px] text-[#D6D8D8] hover:bg-white/[0.06]"
                >
                  <Copy className="h-3 w-3" />
                  Copy
                </button>
              </div>
              <button
                onClick={() => setJustCreated(null)}
                className="mt-3 text-[13px] text-[#D6D8D8]/70 hover:text-[#D6D8D8]"
              >
                I've copied it — dismiss
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Active principals */}
      <section>
        <div className="flex items-baseline justify-between">
          <h3 className="text-[14px] font-medium text-[#D6D8D8]">Active</h3>
          <span className="text-[13px] text-[#D6D8D8]/70">
            <span className="font-mono tabular-nums text-[#D6D8D8]">{grouped.active.length}</span> active
          </span>
        </div>
        <ul className="mt-3 space-y-2">
          {grouped.active.length === 0 && (
            <li className="rounded-lg border border-dashed border-white/10 p-5 text-center text-[14px] text-[#D6D8D8]/70">
              No active principals yet.
            </li>
          )}
          {grouped.active.map((p) => (
            <PrincipalRow key={p.id} sp={p} onRevoke={() => revoke(p.id)} />
          ))}
        </ul>
      </section>

      {/* Revoked / expired */}
      {grouped.revoked.length > 0 && (
        <section>
          <h3 className="text-[14px] font-medium text-[#D6D8D8]">Revoked / expired</h3>
          <ul className="mt-3 space-y-2">
            {grouped.revoked.map((p) => (
              <PrincipalRow key={p.id} sp={p} muted />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function PrincipalRow({
  sp,
  onRevoke,
  muted,
}: {
  sp: ServicePrincipal;
  onRevoke?: () => void;
  muted?: boolean;
}) {
  // Heuristic for stale principal — active but unused for 14+ days.
  const isStale =
    sp.status === "active" &&
    sp.lastUsedAt &&
    Date.now() - new Date(sp.lastUsedAt).getTime() > 14 * 24 * 3600 * 1000;

  return (
    <li
      className={
        "rounded-xl border bg-card p-4 " +
        (muted ? "border-white/5 opacity-60" : "border-white/10")
      }
    >
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[15px] text-[#D6D8D8]">{sp.name}</span>
            <span className="rounded-full border border-white/10 px-1.5 py-0.5 text-[11px] uppercase tracking-widest text-[#D6D8D8]/70">
              {sp.role}
            </span>
            {sp.status === "revoked" && (
              <span className="rounded-full border border-red-400/30 bg-red-400/10 px-1.5 py-0.5 text-[11px] uppercase tracking-widest text-red-300">
                Revoked
              </span>
            )}
            {isStale && (
              <span className="rounded-full border border-amber-400/30 bg-amber-400/10 px-1.5 py-0.5 text-[11px] uppercase tracking-widest text-amber-300">
                Stale
              </span>
            )}
          </div>
          <p className="mt-1 text-[14px] text-[#D6D8D8]/70">{sp.purpose}</p>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-[#D6D8D8]/70">
            <span>
              Created {relativeTime(sp.createdAt)}
            </span>
            {sp.lastUsedAt && (
              <>
                <span className="text-[#D6D8D8]/55">·</span>
                <span>Last used {relativeTime(sp.lastUsedAt)}</span>
              </>
            )}
            {sp.lastUsedIp && (
              <>
                <span className="text-[#D6D8D8]/55">·</span>
                <span className="font-mono">{sp.lastUsedIp}</span>
              </>
            )}
            {sp.secretRotatedAt && (
              <>
                <span className="text-[#D6D8D8]/55">·</span>
                <span>Rotated {relativeTime(sp.secretRotatedAt)}</span>
              </>
            )}
          </div>
        </div>
        <div className="flex items-end gap-4">
          <div className="text-right">
            <div className="font-mono text-[14px] tabular-nums text-[#D6D8D8]">
              {sp.callsLast7d.toLocaleString()}
            </div>
            <div className="text-[11px] uppercase tracking-widest text-[#D6D8D8]/65">
              calls · 7d
            </div>
          </div>
          {sp.status === "active" && onRevoke && (
            <button
              onClick={onRevoke}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.03] px-3 py-1.5 text-[13px] text-[#D6D8D8] hover:border-red-400/30 hover:text-red-300"
            >
              <ShieldOff className="h-3 w-3" />
              Revoke
            </button>
          )}
          {sp.status === "revoked" && (
            <XCircle className="h-4 w-4 text-red-300/75" />
          )}
        </div>
      </div>
    </li>
  );
}
