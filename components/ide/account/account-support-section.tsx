"use client";

import { AccountSupportFaq } from "@/components/ide/account/account-support-faq";
import { useLocale } from "@/components/i18n/locale-provider";
import { BRAND_NAME, brandDemoEmail, brandSupportEmail } from "@/lib/brand";

export function AccountSupportSection() {
  const { t } = useLocale();
  const supportEmail = brandSupportEmail();
  const salesEmail = brandDemoEmail();

  return (
    <div className="space-y-4">
      <AccountSupportFaq />
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
          <h2 className="text-[13px] uppercase tracking-[0.14em] text-[#D6D8D8]/55">
            {t("account.supportHelpTitle")}
          </h2>
          <p className="mt-2 text-[14px] leading-relaxed text-[#D6D8D8]/70">
            {t("account.supportHelpBody")}
          </p>
          <a
            href={`mailto:${supportEmail}`}
            className="mt-4 inline-flex text-[13px] underline hover:text-[#D6D8D8]"
          >
            {t("account.contactSupport")}
          </a>
        </div>
        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
          <h2 className="text-[13px] uppercase tracking-[0.14em] text-[#D6D8D8]/55">
            {t("account.enterpriseTitle")}
          </h2>
          <p className="mt-2 text-[14px] leading-relaxed text-[#D6D8D8]/70">
            {t("account.enterpriseBody", { brand: BRAND_NAME })}
          </p>
          <a
            href={`mailto:${salesEmail}`}
            className="mt-4 inline-flex text-[13px] underline hover:text-[#D6D8D8]"
          >
            {t("account.contactSales")}
          </a>
        </div>
      </div>
    </div>
  );
}
