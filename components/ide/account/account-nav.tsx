"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLocale } from "@/components/i18n/locale-provider";
import {
  LOOKUP_ACCOUNT_API_PATH,
  LOOKUP_ACCOUNT_CONNECTIONS_PATH,
  LOOKUP_ACCOUNT_LEGAL_PATH,
  LOOKUP_ACCOUNT_PRIVACY_PATH,
  LOOKUP_ACCOUNT_SETTINGS_PATH,
  LOOKUP_ACCOUNT_SUPPORT_PATH,
  LOOKUP_ACCOUNT_USAGE_PATH,
} from "@/lib/lookup-product";
import { cn } from "@/lib/utils";

const ACCOUNT_TABS = [
  { href: LOOKUP_ACCOUNT_USAGE_PATH, labelKey: "account.sections.planUsage" },
  { href: LOOKUP_ACCOUNT_SETTINGS_PATH, labelKey: "account.sections.settings" },
  { href: LOOKUP_ACCOUNT_CONNECTIONS_PATH, labelKey: "account.sections.connections" },
  { href: LOOKUP_ACCOUNT_API_PATH, labelKey: "account.sections.api" },
  { href: LOOKUP_ACCOUNT_SUPPORT_PATH, labelKey: "account.sections.support" },
  { href: LOOKUP_ACCOUNT_PRIVACY_PATH, labelKey: "account.sections.privacy" },
  { href: LOOKUP_ACCOUNT_LEGAL_PATH, labelKey: "account.sections.legal" },
] as const;

export function AccountNav() {
  const pathname = usePathname();
  const { t } = useLocale();

  return (
    <nav
      aria-label="Account sections"
      className="sticky top-0 z-10 -mx-1 flex gap-1 overflow-x-auto border-b border-white/[0.08] bg-background/95 px-1 py-2 backdrop-blur-sm"
    >
      {ACCOUNT_TABS.map((tab) => {
        const isActive =
          pathname === tab.href || pathname.startsWith(`${tab.href}/`);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={isActive ? "page" : undefined}
            className={cn(
              "shrink-0 rounded-md px-3 py-1.5 text-[13px] transition-colors",
              isActive
                ? "bg-white/[0.08] text-[#D6D8D8]"
                : "text-[#D6D8D8]/70 hover:bg-white/[0.06] hover:text-[#D6D8D8]"
            )}
          >
            {t(tab.labelKey)}
          </Link>
        );
      })}
    </nav>
  );
}
