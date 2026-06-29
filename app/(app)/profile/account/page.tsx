"use client";

// My account — personal identity. Name and position title are user-editable;
// email and platform role are read-only because they're identity-provider
// controlled (§7.5 — role flows from IdP group membership, not self-service).
//
// This used to live in the avatar dropdown header — moved out so the dropdown
// can stay light and so the user has a real place to update their info.

import { useEffect, useState } from "react";
import Link from "next/link";
import { useStore } from "@/lib/store";
import { useCurrentUser } from "@/components/profile/use-current-user";
import { ROLE_LABEL, ROLE_SUMMARY } from "@/lib/rbac";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import {
  Briefcase,
  CheckCircle2,
  Lock,
  Mail,
  ShieldCheck,
  User as UserIcon,
} from "lucide-react";

export default function AccountPage() {
  const user = useCurrentUser();
  const updateUserProfile = useStore((s) => s.updateUserProfile);
  const appendAudit = useStore((s) => s.appendAudit);

  const [fullName, setFullName] = useState("");
  const [positionTitle, setPositionTitle] = useState("");
  const [savedAt, setSavedAt] = useState<number | null>(null);

  useEffect(() => {
    if (!user) return;
    setFullName(user.fullName);
    setPositionTitle(user.positionTitle ?? "");
    setSavedAt(null);
  }, [user]);

  const dirty =
    user &&
    (fullName !== user.fullName || positionTitle !== (user.positionTitle ?? ""));

  function save() {
    if (!user || !fullName.trim()) return;
    updateUserProfile(user.id, {
      fullName: fullName.trim(),
      positionTitle: positionTitle.trim() || undefined,
    });
    appendAudit({
      actorId: user.id,
      actorKind: "user",
      action: "user.profile_update",
      resourceKind: "user",
      resourceId: user.id,
      justification: "Self-service profile edit",
    });
    setSavedAt(Date.now());
  }

  if (!user) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center text-[14px] text-[#D6D8D8]/70">
        Loading account…
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <header>
        <h2 className="text-[18px] font-medium tracking-tight text-[#D6D8D8]">Profile</h2>
        <p className="mt-1 text-[15px] text-[#D6D8D8]/70">
          Your identity inside the platform. Edit your name and position title; email and
          access level are managed by your identity provider.
        </p>
      </header>

      {/* Identity card — read-only summary at the top */}
      <section className="rounded-xl border border-white/10 bg-card p-5">
        <div className="flex items-start gap-4">
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[#D6D8D8] text-[16px] font-semibold text-[#0F1523]">
            {initials(user.fullName)}
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-[16px] font-medium text-[#D6D8D8]">{user.fullName}</div>
            {user.positionTitle && (
              <div className="mt-0.5 text-[14px] text-[#D6D8D8]/70">{user.positionTitle}</div>
            )}
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Badge variant="outline" className="text-[12px] uppercase tracking-widest">
                {ROLE_LABEL[user.role]}
              </Badge>
              <span className="text-[13px] text-[#D6D8D8]/70">{user.team}</span>
            </div>
          </div>
        </div>
      </section>

      {/* Editable section */}
      <section className="rounded-xl border border-white/10 bg-card p-5 space-y-5">
        <h3 className="text-[15px] font-medium text-[#D6D8D8]">Profile</h3>

        <Field
          icon={UserIcon}
          label="Full name"
          hint="Shown across the platform, in audit logs, and on case attributions."
        >
          <Input
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="text-[14px]"
            placeholder="Your name"
            required
          />
        </Field>

        <Field
          icon={Briefcase}
          label="Position title"
          hint="Your job title inside your organization. Free text — e.g. “Threat Intelligence Analyst II”, “Director, Security Operations”."
        >
          <Input
            value={positionTitle}
            onChange={(e) => setPositionTitle(e.target.value)}
            className="text-[14px]"
            placeholder="e.g. Senior Threat Intelligence Analyst"
          />
        </Field>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
          <div className="text-[13px] text-[#D6D8D8]/70">
            {savedAt && !dirty && (
              <span className="inline-flex items-center gap-1 text-emerald-300">
                <CheckCircle2 className="h-3 w-3" />
                Saved
              </span>
            )}
          </div>
          <Button
            onClick={save}
            disabled={!dirty || !fullName.trim()}
            className="bg-[#D6D8D8] hover:bg-white text-[#0F1523] disabled:opacity-40"
          >
            Save changes
          </Button>
        </div>
      </section>

      {/* Read-only · IdP-managed */}
      <section className="rounded-xl border border-white/10 bg-card p-5 space-y-5">
        <div className="flex items-center justify-between">
          <h3 className="text-[15px] font-medium text-[#D6D8D8]">Identity provider</h3>
          <Link
            href="/profile/identity"
            className="text-[13px] text-[#D6D8D8]/70 hover:text-[#D6D8D8]"
          >
            Manage →
          </Link>
        </div>

        <ReadOnlyField icon={Mail} label="Email" value={user.email} subtle="Sign-in identity from your IdP." />
        <ReadOnlyField
          icon={ShieldCheck}
          label="Access level"
          value={ROLE_LABEL[user.role]}
          subtle={`${ROLE_SUMMARY[user.role]}`}
          chip
        />
        <ReadOnlyField icon={Briefcase} label="Team" value={user.team} subtle="From IdP group membership." />
      </section>

      <section className="rounded-xl border border-white/10 bg-card p-5 space-y-3">
        <h3 className="text-[15px] font-medium text-[#D6D8D8]">Privacy & agreements</h3>
        <p className="text-[14px] text-[#D6D8D8]/70">
          Review platform legal documents or export your personal data (GDPR Art. 15).
        </p>
        <div className="flex flex-wrap gap-3 text-[14px]">
          <Link href="/legal" className="text-[#D6D8D8]/80 underline hover:text-[#D6D8D8]">
            Legal center
          </Link>
          <Link href="/legal/privacy" className="text-[#D6D8D8]/80 underline hover:text-[#D6D8D8]">
            Privacy Policy
          </Link>
          <Link href="/legal/terms" className="text-[#D6D8D8]/80 underline hover:text-[#D6D8D8]">
            Terms
          </Link>
          {user.role === "admin" && (
            <Link href="/legal/dpa" className="text-[#D6D8D8]/80 underline hover:text-[#D6D8D8]">
              DPA
            </Link>
          )}
          <a
            href="/api/v1/users/me"
            className="text-[#D6D8D8]/80 underline hover:text-[#D6D8D8]"
          >
            Export my data (JSON)
          </a>
        </div>
      </section>

      {/* Submission quality — only when present */}
      {user.qualityScore !== undefined && (
        <section className="rounded-xl border border-white/10 bg-card p-5">
          <div className="text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
            Submission quality (§6.6)
          </div>
          <div className="mt-3 grid grid-cols-2 gap-6">
            <div>
              <div className="text-[13px] text-[#D6D8D8]/70">Quality score</div>
              <div className="mt-1 font-mono text-[24px] tabular-nums text-[#D6D8D8]">
                {Math.round(user.qualityScore * 100)}%
              </div>
            </div>
            <div>
              <div className="text-[13px] text-[#D6D8D8]/70">Override rate</div>
              <div className="mt-1 font-mono text-[24px] tabular-nums text-[#D6D8D8]">
                {Math.round((user.overrideRate ?? 0) * 100)}%
              </div>
            </div>
          </div>
          <p className="mt-4 text-[13px] text-[#D6D8D8]/70">
            Visible to your CTI lead. Not gamified — a management surface, not a leaderboard.
          </p>
        </section>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Building blocks

function Field({
  icon: Icon,
  label,
  hint,
  children,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  hint: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <Label className="inline-flex items-center gap-1.5 text-[14px] font-medium text-[#D6D8D8]/80">
        <Icon className="h-3.5 w-3.5 text-[#D6D8D8]/70" />
        {label}
      </Label>
      {children}
      <p className="text-[13px] text-[#D6D8D8]/70">{hint}</p>
    </div>
  );
}

function ReadOnlyField({
  icon: Icon,
  label,
  value,
  subtle,
  chip,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  subtle?: string;
  chip?: boolean;
}) {
  return (
    <div className="flex items-start gap-3">
      <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#D6D8D8]/70" />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="text-[14px] font-medium text-[#D6D8D8]/80">{label}</span>
          <Lock className="h-2.5 w-2.5 text-[#D6D8D8]/65" />
        </div>
        {chip ? (
          <Badge variant="outline" className="mt-1 text-[12px] uppercase tracking-widest">
            {value}
          </Badge>
        ) : (
          <div className="mt-0.5 font-mono text-[14px] text-[#D6D8D8]">{value}</div>
        )}
        {subtle && <p className="mt-1 text-[13px] text-[#D6D8D8]/70">{subtle}</p>}
      </div>
    </div>
  );
}

function initials(name: string): string {
  return name
    .split(" ")
    .map((s) => s[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}
