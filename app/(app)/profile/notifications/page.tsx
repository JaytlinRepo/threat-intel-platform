"use client";

import { useEffect, useState } from "react";
import { useStore } from "@/lib/store";
import { useCurrentUser } from "@/components/profile/use-current-user";
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  loadNotificationPreferences,
  saveNotificationPreferences,
  type NotificationChannel,
  type NotificationPreference,
} from "@/lib/notification-preferences";
import {
  loadNotificationPreferencesAction,
  saveNotificationPreferencesAction,
} from "@/lib/email/preferences-actions";
import { isPersistenceEnabledClient } from "@/lib/persistence/config";
import { Button } from "@/components/ui/button";
import { TooltipInfo } from "@/components/ui/tooltip-info";
import { CheckCircle2 } from "lucide-react";
import { cn } from "@/lib/utils";

export default function NotificationsPage() {
  const user = useCurrentUser();
  const appendAudit = useStore((s) => s.appendAudit);
  const persistenceEnabled = isPersistenceEnabledClient();

  const [prefs, setPrefs] = useState<NotificationPreference[]>(
    DEFAULT_NOTIFICATION_PREFERENCES
  );
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [syncedToServer, setSyncedToServer] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      if (persistenceEnabled) {
        const serverPrefs = await loadNotificationPreferencesAction();
        if (!cancelled) {
          setPrefs(serverPrefs);
          setSyncedToServer(true);
        }
        return;
      }
      if (!cancelled) {
        setPrefs(loadNotificationPreferences());
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [user?.id, persistenceEnabled]);

  function toggle(id: string, channel: NotificationChannel) {
    setPrefs((current) =>
      current.map((p) => {
        if (p.id !== id) return p;
        return channel === "email" ? { ...p, email: !p.email } : { ...p, inApp: !p.inApp };
      })
    );
    setSavedAt(null);
  }

  async function save() {
    if (!user) return;
    if (persistenceEnabled) {
      await saveNotificationPreferencesAction(prefs);
    } else {
      saveNotificationPreferences(prefs);
    }
    appendAudit({
      actorId: user.id,
      actorKind: "user",
      action: "user.notification_preferences_update",
      resourceKind: "user",
      resourceId: user.id,
      justification: "Updated personal notification preferences",
    });
    setSavedAt(Date.now());
    setSyncedToServer(persistenceEnabled);
  }

  if (!user) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center text-[14px] text-foreground/70">
        Loading account…
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <header>
        <div className="flex items-center gap-2">
          <h2 className="text-[18px] font-medium tracking-tight text-foreground">
            Notifications
          </h2>
          <TooltipInfo>
            Choose what we notify you about and how. Email goes to{" "}
            <span className="font-mono text-[13px]">{user.email}</span>; in-app alerts appear in the
            activity feed and header.
          </TooltipInfo>
        </div>
      </header>

      <section className="overflow-hidden rounded-xl border border-foreground/10 bg-card">
        <div className="grid grid-cols-[1fr_88px_88px] gap-3 border-b border-foreground/10 bg-foreground/[0.02] px-5 py-3 text-[11px] uppercase tracking-[0.18em] text-foreground/55">
          <div>Event</div>
          <div className="text-center">Email</div>
          <div className="text-center">In-app</div>
        </div>
        <ul className="divide-y divide-foreground/[0.06]">
          {prefs.map((pref) => (
            <li
              key={pref.id}
              className="grid grid-cols-[1fr_88px_88px] items-center gap-3 px-5 py-4"
            >
              <div className="min-w-0">
                <div className="text-[15px] font-medium text-foreground">{pref.label}</div>
                <p className="mt-0.5 text-[13px] text-foreground/65">{pref.description}</p>
              </div>
              <ChannelToggle
                checked={pref.email}
                label={`Email for ${pref.label}`}
                onChange={() => toggle(pref.id, "email")}
              />
              <ChannelToggle
                checked={pref.inApp}
                label={`In-app for ${pref.label}`}
                onChange={() => toggle(pref.id, "inApp")}
              />
            </li>
          ))}
        </ul>
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          onClick={() => void save()}
          className="bg-primary text-primary-foreground hover:bg-primary/90"
        >
          Save preferences
        </Button>
        {savedAt && (
          <span className="inline-flex items-center gap-1.5 text-[14px] text-emerald-300/90">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Saved
          </span>
        )}
      </div>

      <p className="text-[13px] text-foreground/55">
        {syncedToServer
          ? "Preferences are saved to your account and respected when the platform sends email notifications."
          : "Prototype — preferences are stored in this browser only until database persistence is enabled."}
      </p>
    </div>
  );
}

function ChannelToggle({
  checked,
  label,
  onChange,
}: {
  checked: boolean;
  label: string;
  onChange: () => void;
}) {
  return (
    <div className="flex justify-center">
      <button
        type="button"
        role="checkbox"
        aria-checked={checked}
        aria-label={label}
        onClick={onChange}
        className={cn(
          "relative h-6 w-11 rounded-full border transition-colors",
          checked
            ? "border-foreground/40 bg-primary"
            : "border-foreground/15 bg-foreground/[0.04] dark:bg-black/20"
        )}
      >
        <span
          className={cn(
            "absolute top-0.5 h-5 w-5 rounded-full bg-background transition-transform",
            checked ? "left-[22px]" : "left-0.5"
          )}
        />
      </button>
    </div>
  );
}
