"use client";

import { useLocale } from "@/components/i18n/locale-provider";
import { BRAND_NAME } from "@/lib/brand";
import { LOOKUP_SUPPORT_FAQ_IDS } from "@/lib/ide/support-faq";
import { cn } from "@/lib/utils";

export function AccountSupportFaq() {
  const { t } = useLocale();

  return (
    <div className="rounded-xl border border-foreground/10 bg-foreground/[0.03] p-4">
      <h2 className="text-[13px] uppercase tracking-[0.14em] text-foreground/55">
        {t("account.faq.title")}
      </h2>
      <p className="mt-2 text-[14px] text-foreground/65">{t("account.faq.intro")}</p>
      <div className="mt-4 divide-y divide-foreground/[0.06]">
        {LOOKUP_SUPPORT_FAQ_IDS.map((id) => (
          <details key={id} className="group py-3 first:pt-0 last:pb-0">
            <summary
              className={cn(
                "cursor-pointer list-none text-[14px] font-medium text-foreground/90",
                "[&::-webkit-details-marker]:hidden"
              )}
            >
              <span className="flex items-start justify-between gap-3">
                <span>{t(`account.faq.${id}.question`)}</span>
                <span className="shrink-0 text-foreground/40 transition-transform group-open:rotate-180">
                  ▾
                </span>
              </span>
            </summary>
            <p className="mt-2 text-[13px] leading-relaxed text-foreground/70">
              {t(
                `account.faq.${id}.answer`,
                id === "enterpriseProduct" ? { brand: BRAND_NAME } : undefined
              )}
            </p>
          </details>
        ))}
      </div>
    </div>
  );
}
