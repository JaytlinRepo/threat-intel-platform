"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
import { useLocale } from "@/components/i18n/locale-provider";
import {
  ideGetNotificationPreferencesAction,
  ideUpdateNotificationPreferencesAction,
} from "@/lib/ide/actions";
import {
  DEFAULT_LOOKUP_NOTIFICATION_PREFERENCES,
  type LookupNotificationPreference,
} from "@/lib/ide/lookup-notification-preferences";
import { cn } from "@/lib/utils";

export function AccountNotificationsSection() {
  const { t } = useLocale();
  const [loading, setLoading] = useState(true);
  const [prefs, setPrefs] = useState<LookupNotificationPreference[]>(
    DEFAULT_LOOKUP_NOTIFICATION_PREFERENCES
  );
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void ideGetNotificationPreferencesAction()
      .then((serverPrefs) => {
        if (!cancelled) setPrefs(serverPrefs);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : String(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  function toggle(id: string) {
    setPrefs((current) =>
      current.map((pref) => (pref.id === id ? { ...pref, email: !pref.email } : pref))
    );
    setSaved(false);
  }

  async function save() {
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      await ideUpdateNotificationPreferencesAction(prefs);
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center gap-2 rounded-2xl border border-foreground/[0.08] bg-gradient-to-b from-foreground/[0.03] to-transparent p-5 shadow-[0_10px_30px_-20px_hsl(var(--brand-magenta)/0.3)] text-[14px] text-foreground/65">
        <Loader2 className="h-4 w-4 animate-spin" />
        {t("account.notifications.loading")}
      </div>
    );
  }

  return (
    <section className="rounded-2xl border border-foreground/[0.08] bg-gradient-to-b from-foreground/[0.03] to-transparent p-5 shadow-[0_10px_30px_-20px_hsl(var(--brand-magenta)/0.3)]">
      <h2 className="text-[13px] uppercase tracking-[0.14em] text-foreground/55">
        {t("account.notifications.title")}
      </h2>
      <p className="mt-2 text-[14px] text-foreground/70">{t("account.notifications.description")}</p>

      <ul className="mt-5 divide-y divide-foreground/[0.06] rounded-lg border border-foreground/10">
        {prefs.map((pref) => (
          <li key={pref.id} className="flex items-center justify-between gap-4 px-4 py-3">
            <div className="min-w-0">
              <div className="text-[14px] font-medium text-foreground">{pref.label}</div>
              <p className="mt-0.5 text-[13px] text-foreground/65">{pref.description}</p>
            </div>
            <EmailToggle
              checked={pref.email}
              label={pref.label}
              onChange={() => toggle(pref.id)}
            />
          </li>
        ))}
      </ul>

      {error && <p className="mt-3 text-[13px] text-red-800 dark:text-red-100/90">{error}</p>}

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={busy}
          onClick={() => void save()}
          className="rounded-md bg-primary px-4 py-2 text-[14px] font-medium text-primary-foreground disabled:opacity-50"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : t("account.notifications.save")}
        </button>
        {saved ? (
          <span className="inline-flex items-center gap-1 text-[13px] text-emerald-300">
            <CheckCircle2 className="h-3.5 w-3.5" />
            {t("account.profile.saved")}
          </span>
        ) : null}
      </div>
    </section>
  );
}

function EmailToggle({
  checked,
  label,
  onChange,
}: {
  checked: boolean;
  label: string;
  onChange: () => void;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={`Email for ${label}`}
      onClick={onChange}
      className={cn(
        "relative h-6 w-11 shrink-0 rounded-full border transition-colors",
        checked ? "border-foreground/40 bg-primary" : "border-foreground/15 bg-foreground/[0.04] dark:bg-black/20"
      )}
    >
      <span
        className={cn(
          "absolute top-0.5 h-5 w-5 rounded-full bg-background transition-transform",
          checked ? "left-[22px]" : "left-0.5"
        )}
      />
    </button>
  );
}
