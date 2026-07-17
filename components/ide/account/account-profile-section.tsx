"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { CheckCircle2, Loader2, Lock, Mail, Phone, User as UserIcon } from "lucide-react";
import { PasswordInput } from "@/components/auth/password-input";
import { useLocale } from "@/components/i18n/locale-provider";
import {
  ideChangePasswordAction,
  ideGetAccountProfileAction,
  ideUpdateAccountProfileAction,
} from "@/lib/ide/actions";
import { confirmPasswordError, passwordStrengthError } from "@/lib/auth/password-validation";

export function AccountProfileSection() {
  const { t } = useLocale();
  const { data: session, update: updateSession } = useSession();

  const [loading, setLoading] = useState(true);
  const [profileError, setProfileError] = useState<string | null>(null);

  const [fullName, setFullName] = useState("");
  const [savedName, setSavedName] = useState("");
  const [email, setEmail] = useState("");
  const [maskedPhone, setMaskedPhone] = useState<string | null>(null);
  const [emailVerified, setEmailVerified] = useState(false);
  const [phoneVerified, setPhoneVerified] = useState(false);
  const [hasPassword, setHasPassword] = useState(false);
  const [nameBusy, setNameBusy] = useState(false);
  const [nameSaved, setNameSaved] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordSaved, setPasswordSaved] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  const nameDirty = fullName.trim() !== savedName.trim();
  const showPasswordForm = hasPassword;

  useEffect(() => {
    let cancelled = false;
    void ideGetAccountProfileAction()
      .then((profile) => {
        if (cancelled) return;
        setFullName(profile.fullName);
        setSavedName(profile.fullName);
        setEmail(profile.email);
        setMaskedPhone(profile.maskedPhone);
        setEmailVerified(profile.emailVerified);
        setPhoneVerified(profile.phoneVerified);
        setHasPassword(profile.hasPassword);
      })
      .catch((err) => {
        if (!cancelled) {
          setProfileError(err instanceof Error ? err.message : String(err));
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function saveName() {
    if (nameBusy || !nameDirty || !fullName.trim()) return;
    setNameBusy(true);
    setNameError(null);
    setNameSaved(false);
    try {
      const result = await ideUpdateAccountProfileAction(fullName.trim());
      setSavedName(result.fullName);
      setFullName(result.fullName);
      setNameSaved(true);
      await updateSession({ name: result.fullName });
    } catch (err) {
      setNameError(err instanceof Error ? err.message : String(err));
    } finally {
      setNameBusy(false);
    }
  }

  async function savePassword(event: React.FormEvent) {
    event.preventDefault();
    if (passwordBusy) return;
    setPasswordError(null);
    setPasswordSaved(false);

    const strengthError = passwordStrengthError(newPassword);
    if (strengthError) {
      setPasswordError(strengthError);
      return;
    }
    const matchError = confirmPasswordError(newPassword, confirmPassword);
    if (matchError) {
      setPasswordError(matchError);
      return;
    }

    setPasswordBusy(true);
    try {
      await ideChangePasswordAction({
        currentPassword,
        newPassword,
        confirmPassword,
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordSaved(true);
    } catch (err) {
      setPasswordError(err instanceof Error ? err.message : String(err));
    } finally {
      setPasswordBusy(false);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center gap-2 rounded-2xl border border-foreground/[0.08] bg-gradient-to-b from-foreground/[0.03] to-transparent p-5 shadow-[0_10px_30px_-20px_hsl(var(--brand-magenta)/0.3)] text-[14px] text-foreground/65">
        <Loader2 className="h-4 w-4 animate-spin" />
        {t("account.profile.loading")}
      </div>
    );
  }

  if (profileError) {
    return (
      <div className="rounded-xl border border-red-600/40 bg-red-500/[0.10] p-5 text-[14px] text-red-900 dark:border-red-500/25 dark:bg-red-500/[0.08] dark:text-red-100/90">
        {profileError}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-foreground/[0.08] bg-gradient-to-b from-foreground/[0.03] to-transparent p-5 shadow-[0_10px_30px_-20px_hsl(var(--brand-magenta)/0.3)]">
        <h2 className="text-[13px] uppercase tracking-[0.14em] text-foreground/55">
          {t("account.profile.title")}
        </h2>
        <p className="mt-2 text-[14px] text-foreground/70">{t("account.profile.description")}</p>

        <div className="mt-5 space-y-4">
          <label className="block">
            <span className="mb-1 flex items-center gap-1.5 text-[13px] text-foreground/70">
              <UserIcon className="h-3.5 w-3.5" />
              {t("account.profile.fullName")}
            </span>
            <input
              type="text"
              value={fullName}
              onChange={(e) => {
                setFullName(e.target.value);
                setNameSaved(false);
              }}
              className="w-full rounded-md border border-foreground/10 bg-card px-3 py-2.5 text-[15px] text-foreground outline-none focus:border-foreground/30"
              autoComplete="name"
            />
          </label>

          <div className="grid gap-3 sm:grid-cols-2">
            <ReadOnlyContact
              icon={Mail}
              label={t("account.profile.email")}
              value={email}
              verified={emailVerified}
              verifiedLabel={t("account.profile.verified")}
            />
            {maskedPhone ? (
              <ReadOnlyContact
                icon={Phone}
                label={t("account.profile.phone")}
                value={maskedPhone}
                verified={phoneVerified}
                verifiedLabel={t("account.profile.verified")}
              />
            ) : null}
          </div>

          {nameError && <p className="text-[13px] text-red-800 dark:text-red-100/90">{nameError}</p>}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-foreground/10 pt-4">
            <div className="text-[13px] text-emerald-300">
              {nameSaved && !nameDirty ? (
                <span className="inline-flex items-center gap-1">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {t("account.profile.saved")}
                </span>
              ) : null}
            </div>
            <button
              type="button"
              disabled={nameBusy || !nameDirty || !fullName.trim()}
              onClick={() => void saveName()}
              className="rounded-md bg-primary px-4 py-2 text-[14px] font-medium text-primary-foreground disabled:opacity-50"
            >
              {nameBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : t("account.profile.saveName")}
            </button>
          </div>
        </div>
      </section>

      {showPasswordForm ? (
        <section className="rounded-2xl border border-foreground/[0.08] bg-gradient-to-b from-foreground/[0.03] to-transparent p-5 shadow-[0_10px_30px_-20px_hsl(var(--brand-magenta)/0.3)]">
          <h2 className="text-[13px] uppercase tracking-[0.14em] text-foreground/55">
            {t("account.profile.passwordTitle")}
          </h2>
          <p className="mt-2 text-[14px] text-foreground/70">{t("account.profile.passwordDescription")}</p>

          <form className="mt-5 space-y-3" onSubmit={savePassword}>
            <label className="block">
              <span className="mb-1 block text-[13px] text-foreground/70">
                {t("account.profile.currentPassword")}
              </span>
              <PasswordInput
                autoComplete="current-password"
                required
                value={currentPassword}
                onChange={setCurrentPassword}
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[13px] text-foreground/70">
                {t("account.profile.newPassword")}
              </span>
              <PasswordInput
                autoComplete="new-password"
                required
                value={newPassword}
                onChange={setNewPassword}
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[13px] text-foreground/70">
                {t("account.profile.confirmPassword")}
              </span>
              <PasswordInput
                autoComplete="new-password"
                required
                value={confirmPassword}
                onChange={setConfirmPassword}
              />
            </label>

            {passwordError && <p className="text-[13px] text-red-800 dark:text-red-100/90">{passwordError}</p>}
            {passwordSaved && (
              <p className="inline-flex items-center gap-1 text-[13px] text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5" />
                {t("account.profile.passwordUpdated")}
              </p>
            )}

            <button
              type="submit"
              disabled={passwordBusy}
              className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-[14px] font-medium text-primary-foreground disabled:opacity-50"
            >
              {passwordBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {t("account.profile.updatePassword")}
            </button>
          </form>
        </section>
      ) : session?.user?.email ? (
        <section className="rounded-2xl border border-foreground/[0.08] bg-gradient-to-b from-foreground/[0.03] to-transparent p-5 shadow-[0_10px_30px_-20px_hsl(var(--brand-magenta)/0.3)] text-[14px] text-foreground/70">
          <Lock className="mb-2 h-4 w-4 text-foreground/55" />
          {t("account.profile.passwordUnavailable")}
        </section>
      ) : null}
    </div>
  );
}

function ReadOnlyContact({
  icon: Icon,
  label,
  value,
  verified,
  verifiedLabel,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  verified: boolean;
  verifiedLabel: string;
}) {
  return (
    <div className="rounded-md border border-foreground/10 bg-card/40 px-3 py-2.5">
      <div className="flex items-center gap-1.5 text-[12px] uppercase tracking-[0.12em] text-foreground/55">
        <Icon className="h-3 w-3" />
        {label}
        <Lock className="h-2.5 w-2.5" />
      </div>
      <div className="mt-1 text-[14px] text-foreground">{value}</div>
      {verified ? (
        <div className="mt-1 text-[12px] text-emerald-300/90">{verifiedLabel}</div>
      ) : null}
    </div>
  );
}
