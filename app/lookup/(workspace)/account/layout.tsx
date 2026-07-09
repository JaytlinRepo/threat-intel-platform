"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { AccountNav } from "@/components/ide/account/account-nav";
import { useLocale } from "@/components/i18n/locale-provider";
import {
  LOOKUP_ACCOUNT_LEGAL_PATH,
  LOOKUP_ACCOUNT_PRIVACY_PATH,
  LOOKUP_ACCOUNT_SETTINGS_PATH,
  LOOKUP_ACCOUNT_SUPPORT_PATH,
  LOOKUP_ACCOUNT_USAGE_PATH,
  LOOKUP_HOME_PATH,
} from "@/lib/lookup-product";

function accountPageDescription(pathname: string, t: (key: string) => string): string {
  if (pathname.startsWith(LOOKUP_ACCOUNT_SETTINGS_PATH)) {
    return t("account.sections.settingsDescription");
  }
  if (pathname.startsWith(LOOKUP_ACCOUNT_SUPPORT_PATH)) {
    return t("account.sections.supportDescription");
  }
  if (pathname.startsWith(LOOKUP_ACCOUNT_PRIVACY_PATH)) {
    return t("account.sections.privacyDescription");
  }
  if (pathname.startsWith(LOOKUP_ACCOUNT_LEGAL_PATH)) {
    return t("account.sections.legalDescription");
  }
  if (pathname.startsWith(LOOKUP_ACCOUNT_USAGE_PATH)) {
    return t("account.sections.planUsageDescription");
  }
  return t("account.pageIntro");
}

export default function AccountLayout({ children }: { children: ReactNode }) {
  const { t } = useLocale();
  const pathname = usePathname();

  return (
    <div className="h-full overflow-y-auto p-4 md:p-6">
      <div className="mx-auto max-w-4xl">
        <Link
          href={LOOKUP_HOME_PATH}
          className="mb-4 inline-flex items-center gap-1.5 rounded-md px-1 py-1 text-[13px] text-[#D6D8D8]/70 transition-colors hover:bg-white/[0.06] hover:text-[#D6D8D8]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          {t("account.backToLookup")}
        </Link>
        <h1 className="text-[22px] font-medium">{t("account.title")}</h1>
        <p className="mt-1 max-w-2xl text-[14px] text-[#D6D8D8]/65">
          {accountPageDescription(pathname, t)}
        </p>

        <div className="mt-6">
          <AccountNav />
        </div>

        <div className="mt-8">{children}</div>
      </div>
    </div>
  );
}
