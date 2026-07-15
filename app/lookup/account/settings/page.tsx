"use client";

import { LanguageSetting } from "@/components/i18n/language-setting";
import { AccountProfileSection } from "@/components/ide/account/account-profile-section";
import { AccountNotificationsSection } from "@/components/ide/account/account-notifications-section";

export default function AccountSettingsPage() {
  return (
    <div className="space-y-4">
      <AccountProfileSection />
      <AccountNotificationsSection />
      <div className="rounded-xl border border-foreground/10 bg-foreground/[0.03] p-4">
        <LanguageSetting />
      </div>
    </div>
  );
}
