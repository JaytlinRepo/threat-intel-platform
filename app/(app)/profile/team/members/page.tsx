"use client";

import Link from "next/link";
import { useStore } from "@/lib/store";
import { canEdit, canRead, canSubmit, ROLE_LABEL, ROLE_SUMMARY } from "@/lib/rbac";
import { Lock } from "lucide-react";
import { cn } from "@/lib/utils";

export default function TeamMembersPage() {
  const users = useStore((s) => s.users);
  const currentUser = useStore((s) => s.currentUser());
  const setUserPermissions = useStore((s) => s.setUserPermissions);
  const isAdmin = currentUser.role === "admin";

  if (!isAdmin) return <PermissionDenied />;

  return (
    <div className="space-y-6">
      <header>
        <h2 className="text-[20px] font-medium text-[#D6D8D8]">Team members</h2>
        <p className="mt-1 max-w-2xl text-[14px] text-[#D6D8D8]/70">
          Tenant role (User vs Tenant admin) is assigned by your identity provider at sign-in — see{" "}
          <Link href="/profile/identity" className="text-[hsl(var(--brand-cyan))] hover:underline">
            Identity provider
          </Link>
          . Grant read, edit, and submit permissions per analyst below.
        </p>
      </header>

      <div className="overflow-x-auto rounded-xl border border-white/10 bg-card">
        <table className="w-full min-w-[640px] text-[14px]">
          <thead className="bg-white/[0.02] text-[12px] uppercase tracking-widest text-[#D6D8D8]/70">
            <tr>
              <th className="px-4 py-2 text-left font-medium">Member</th>
              <th className="px-4 py-2 text-left font-medium">Role</th>
              <th className="px-4 py-2 text-center font-medium">Read</th>
              <th className="px-4 py-2 text-center font-medium">Edit</th>
              <th className="px-4 py-2 text-center font-medium">Submit</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.06]">
            {users.map((u) => {
              const readAllowed = canRead(u);
              const editAllowed = canEdit(u);
              const submitAllowed = canSubmit(u);
              const isTargetAdmin = u.role === "admin";

              return (
                <tr key={u.id}>
                  <td className="px-4 py-2.5 text-[#D6D8D8]">
                    <div>{u.fullName}</div>
                    <div className="text-[12px] text-[#D6D8D8]/65">{u.email}</div>
                    {u.positionTitle && (
                      <div className="text-[12px] text-[#D6D8D8]/55">{u.positionTitle}</div>
                    )}
                  </td>
                  <td className="px-4 py-2.5">
                    <span
                      className="rounded-full border border-white/15 bg-white/[0.03] px-2 py-0.5 text-[12px] uppercase tracking-widest text-[#D6D8D8]"
                      title={ROLE_SUMMARY[u.role]}
                    >
                      {ROLE_LABEL[u.role]}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-center">
                    {isTargetAdmin ? (
                      <span className="text-[13px] text-[#D6D8D8]/65">Always</span>
                    ) : (
                      <PermissionToggle
                        label={`Read for ${u.fullName}`}
                        checked={readAllowed}
                        onChange={(on) => setUserPermissions(u.id, { canRead: on })}
                      />
                    )}
                  </td>
                  <td className="px-4 py-2.5 text-center">
                    {isTargetAdmin ? (
                      <span className="text-[13px] text-[#D6D8D8]/65">Always</span>
                    ) : (
                      <PermissionToggle
                        label={`Edit for ${u.fullName}`}
                        checked={editAllowed}
                        disabled={!readAllowed}
                        onChange={(on) => setUserPermissions(u.id, { canEdit: on })}
                      />
                    )}
                  </td>
                  <td className="px-4 py-2.5 text-center">
                    {isTargetAdmin ? (
                      <span className="text-[13px] text-[#D6D8D8]/65">Always</span>
                    ) : (
                      <PermissionToggle
                        label={`Submit for ${u.fullName}`}
                        checked={submitAllowed}
                        disabled={!editAllowed}
                        onChange={(on) =>
                          setUserPermissions(u.id, { canSubmitIndicators: on })
                        }
                      />
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <p className="text-[13px] text-[#D6D8D8]/60">
        Read — view indicators, cases, and intelligence. Edit — promote, curate, refresh
        enrichment, and update cases. Submit — create new indicators. Disabling read also
        revokes edit and submit.
      </p>
    </div>
  );
}

function PermissionToggle({
  label,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative mx-auto block h-6 w-10 shrink-0 rounded-full border transition-colors disabled:cursor-not-allowed disabled:opacity-40",
        checked
          ? "border-emerald-400/40 bg-emerald-400/15"
          : "border-white/20 bg-white/[0.04]"
      )}
    >
      <span
        className={cn(
          "absolute top-0.5 h-4 w-4 rounded-full bg-[#D6D8D8] transition-transform",
          checked ? "left-[18px]" : "left-0.5"
        )}
      />
    </button>
  );
}

function PermissionDenied() {
  return (
    <div className="rounded-xl border border-white/10 bg-card p-8">
      <div className="flex items-center gap-3">
        <span className="flex h-9 w-9 items-center justify-center rounded-md bg-white/[0.06]">
          <Lock className="h-4 w-4 text-[#D6D8D8]/80" />
        </span>
        <div>
          <div className="text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
            Tenant admin only
          </div>
          <p className="mt-1 text-[14px] text-[#D6D8D8]/85">
            Team management is admin-only. Contact your admin if you need access.
          </p>
        </div>
      </div>
    </div>
  );
}
