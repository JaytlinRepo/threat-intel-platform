"use client";

import { useStore } from "@/lib/store";
import { useIsAdmin } from "@/components/profile/use-current-user";
import { ProfileAdminDenied, ProfilePermissionToggle } from "@/components/profile/profile-detail-shared";
import { TooltipInfo } from "@/components/ui/tooltip-info";
import { canEdit, canRead, canSubmit, ROLE_LABEL, ROLE_SUMMARY } from "@/lib/rbac";

export default function TeamMembersPage() {
  const users = useStore((s) => s.users);
  const setUserPermissions = useStore((s) => s.setUserPermissions);
  const isAdmin = useIsAdmin();

  if (!isAdmin) return <ProfileAdminDenied />;

  return (
    <div className="space-y-6">
      <header>
        <div className="flex items-center gap-2">
          <h2 className="text-[20px] font-medium text-foreground">Team members</h2>
          <TooltipInfo>
            Tenant role (User, Developer, or Tenant admin) is assigned by your identity provider at
            sign-in. Grant read, edit, and submit permissions per analyst below.
          </TooltipInfo>
        </div>
      </header>

      <div className="overflow-x-auto rounded-xl border border-foreground/10 bg-card">
        <table className="w-full min-w-[640px] text-[14px]">
          <thead className="bg-foreground/[0.02] text-[12px] uppercase tracking-widest text-foreground/70">
            <tr>
              <th className="px-4 py-2 text-left font-medium">Member</th>
              <th className="px-4 py-2 text-left font-medium">Role</th>
              <th className="px-4 py-2 text-center font-medium">Read</th>
              <th className="px-4 py-2 text-center font-medium">Edit</th>
              <th className="px-4 py-2 text-center font-medium">Submit</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-foreground/[0.06]">
            {users.map((u) => {
              const readAllowed = canRead(u);
              const editAllowed = canEdit(u);
              const submitAllowed = canSubmit(u);
              const isTargetAdmin = u.role === "admin";

              return (
                <tr key={u.id}>
                  <td className="px-4 py-2.5 text-foreground">
                    <div>{u.fullName}</div>
                    <div className="text-[12px] text-foreground/65">{u.email}</div>
                    {u.positionTitle && (
                      <div className="text-[12px] text-foreground/55">{u.positionTitle}</div>
                    )}
                  </td>
                  <td className="px-4 py-2.5">
                    <span
                      className="rounded-full border border-foreground/15 bg-foreground/[0.03] px-2 py-0.5 text-[12px] uppercase tracking-widest text-foreground"
                      title={ROLE_SUMMARY[u.role]}
                    >
                      {ROLE_LABEL[u.role]}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-center">
                    {isTargetAdmin ? (
                      <span className="text-[13px] text-foreground/65">Always</span>
                    ) : (
                      <ProfilePermissionToggle
                        label={`Read for ${u.fullName}`}
                        checked={readAllowed}
                        onChange={(on) => setUserPermissions(u.id, { canRead: on })}
                      />
                    )}
                  </td>
                  <td className="px-4 py-2.5 text-center">
                    {isTargetAdmin ? (
                      <span className="text-[13px] text-foreground/65">Always</span>
                    ) : (
                      <ProfilePermissionToggle
                        label={`Edit for ${u.fullName}`}
                        checked={editAllowed}
                        disabled={!readAllowed}
                        onChange={(on) => setUserPermissions(u.id, { canEdit: on })}
                      />
                    )}
                  </td>
                  <td className="px-4 py-2.5 text-center">
                    {isTargetAdmin ? (
                      <span className="text-[13px] text-foreground/65">Always</span>
                    ) : (
                      <ProfilePermissionToggle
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

      <p className="text-[13px] text-foreground/60">
        Read — view indicators, cases, and intelligence. Edit — promote, curate, refresh
        enrichment, and update cases. Submit — create new indicators. Disabling read also
        revokes edit and submit.
      </p>
    </div>
  );
}
