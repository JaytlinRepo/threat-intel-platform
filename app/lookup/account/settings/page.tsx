"use client";

import { LanguageSetting } from "@/components/i18n/language-setting";
import { AccountProfileSection } from "@/components/ide/account/account-profile-section";
import { AccountNotificationsSection } from "@/components/ide/account/account-notifications-section";
import { AccountMfaSection } from "@/components/ide/account/account-mfa-section";

export default function AccountSettingsPage() {
  return (
    <div className="space-y-4">
      <AccountProfileSection />
      <AccountMfaSection />
      <AccountNotificationsSection />
      <div className="rounded-2xl border border-foreground/[0.08] bg-gradient-to-b from-foreground/[0.03] to-transparent p-4 shadow-[0_10px_30px_-20px_hsl(var(--brand-magenta)/0.3)]">
        <LanguageSetting />
      </div>
    </div>
  );
}
