"use client";

// Identity provider config — singleton per tenant. Shows the configured IdP,
// SCIM provisioning state, and group → role mappings. Editing is mocked; in
// production this would dispatch to the IdP's app registration / SAML metadata
// exchange flow.

import { StatusPill } from "@/components/integrations/status-pill";
import { useStore } from "@/lib/store";
import { relativeTime } from "@/lib/utils";
import { CheckCircle2, Fingerprint, ShieldCheck, XCircle } from "lucide-react";

const KIND_LABEL: Record<string, { name: string; vendor: string }> = {
  entra_id: { name: "Microsoft Entra ID", vendor: "Microsoft" },
  okta: { name: "Okta", vendor: "Okta" },
  generic_saml: { name: "Generic SAML 2.0", vendor: "—" },
  generic_oidc: { name: "Generic OIDC", vendor: "—" },
};

export default function IdentityPage() {
  const idp = useStore((s) => s.idpConfig);
  const meta = KIND_LABEL[idp.kind] || KIND_LABEL.generic_oidc;

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-[18px] font-medium tracking-tight text-[#D6D8D8]">
            Identity provider
          </h2>
          <p className="mt-1 max-w-2xl text-[15px] text-[#D6D8D8]/70">
            Single source of truth for who can sign in and what they're allowed to do.
            Group membership in the IdP drives role assignment; users can't be elevated
            inside the platform.
          </p>
        </div>
        <button
          disabled
          title="Available in production — IdP re-registration required."
          className="inline-flex items-center gap-1.5 rounded-full border border-white/10 px-3 py-1.5 text-[14px] text-[#D6D8D8]/65"
        >
          Reconfigure
        </button>
      </header>

      {/* IdP summary */}
      <section className="rounded-xl border border-white/10 bg-card p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Fingerprint className="h-4 w-4 text-[#D6D8D8]/70" />
              <h3 className="text-[14px] font-medium text-[#D6D8D8]">{meta.name}</h3>
              <StatusPill status={idp.status} />
            </div>
            <p className="mt-1 font-mono text-[13px] text-[#D6D8D8]/70">
              {idp.tenantOrDomain}
            </p>
          </div>
          <div className="text-right text-[13px] text-[#D6D8D8]/70">
            {idp.lastSyncAt && <div>Last sync {relativeTime(idp.lastSyncAt)}</div>}
            <div className="mt-0.5 font-mono uppercase tracking-widest text-[11px]">{idp.kind}</div>
          </div>
        </div>

        <dl className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-3 text-[14px]">
          <Field
            label="SCIM provisioning"
            value={
              idp.scimEndpointConfigured ? (
                <span className="inline-flex items-center gap-1 text-emerald-300">
                  <CheckCircle2 className="h-3 w-3" />
                  Configured
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-amber-300">
                  <XCircle className="h-3 w-3" />
                  Not configured
                </span>
              )
            }
          />
          <Field
            label="Just-in-time elevation (PIM)"
            value={
              idp.pimEnabled ? (
                <span className="inline-flex items-center gap-1 text-emerald-300">
                  <ShieldCheck className="h-3 w-3" />
                  Enabled
                </span>
              ) : (
                <span className="text-[#D6D8D8]/70">Disabled</span>
              )
            }
          />
        </dl>
      </section>

      {/* Group → role mappings */}
      <section className="rounded-xl border border-white/10 bg-card p-5">
        <div className="flex items-baseline justify-between">
          <div>
            <h3 className="text-[15px] font-medium text-[#D6D8D8]">Group → role mappings</h3>
            <p className="mt-0.5 text-[13px] text-[#D6D8D8]/70">
              When a user signs in, the IdP's group membership claims are evaluated in
              order — the first match assigns the role.
            </p>
          </div>
          <span className="text-[13px] text-[#D6D8D8]/70">
            <span className="font-mono tabular-nums text-[#D6D8D8]">
              {idp.groupRoleMappings.length}
            </span>{" "}
            mappings
          </span>
        </div>

        <ul className="mt-4 divide-y divide-white/5 rounded-md border border-white/5">
          {idp.groupRoleMappings.map((m, idx) => (
            <li
              key={m.groupName}
              className="flex items-center justify-between gap-3 px-3 py-2.5 text-[14px]"
            >
              <div className="flex items-center gap-3">
                <span className="font-mono tabular-nums text-[12px] text-[#D6D8D8]/65">
                  {String(idx + 1).padStart(2, "0")}
                </span>
                <span className="font-mono text-[#D6D8D8]">{m.groupName}</span>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-[#D6D8D8]/55">→</span>
                <span className="rounded-full border border-white/15 bg-white/[0.03] px-2 py-0.5 font-mono text-[12px] uppercase tracking-widest text-[#D6D8D8]">
                  {m.role}
                </span>
              </div>
            </li>
          ))}
        </ul>

        <p className="mt-4 text-[13px] text-[#D6D8D8]/70">
          Group names live in the IdP — add new groups there, then map them here.
          Removing a mapping leaves existing user sessions until they expire (max 8h).
        </p>
      </section>

      {/* What's enforced */}
      <section className="rounded-xl border border-white/5 bg-card/40 p-5">
        <h3 className="text-[15px] font-medium text-[#D6D8D8]">What's enforced</h3>
        <ul className="mt-3 space-y-2 text-[14px] text-[#D6D8D8]/70">
          <li className="flex items-start gap-2">
            <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-emerald-300" />
            All sign-in goes through the IdP — no local passwords.
          </li>
          <li className="flex items-start gap-2">
            <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-emerald-300" />
            Role is derived from group membership at sign-in and re-evaluated on each refresh.
          </li>
          <li className="flex items-start gap-2">
            <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-emerald-300" />
            MFA enforcement is delegated to the IdP. The platform doesn't have its own MFA prompt.
          </li>
          <li className="flex items-start gap-2">
            <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-emerald-300" />
            Deprovisioning is instant via SCIM — when a user is removed from the IdP, their
            sessions are revoked within 60s.
          </li>
        </ul>
      </section>
    </div>
  );
}

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-white/5 pb-2">
      <dt className="text-[13px] uppercase tracking-[0.14em] text-[#D6D8D8]/65">{label}</dt>
      <dd className="text-[14px] text-[#D6D8D8]">{value}</dd>
    </div>
  );
}
