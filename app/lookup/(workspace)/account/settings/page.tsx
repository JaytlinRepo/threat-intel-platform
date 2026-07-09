"use client";

import { LanguageSetting } from "@/components/i18n/language-setting";

export default function AccountSettingsPage() {
  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
      <LanguageSetting />
    </div>
  );
}
