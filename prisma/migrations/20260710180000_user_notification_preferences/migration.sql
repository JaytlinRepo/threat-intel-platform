-- Per-event email + in-app toggles (lib/notification-preferences.ts)
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "notificationPreferences" JSONB NOT NULL DEFAULT '{}';
