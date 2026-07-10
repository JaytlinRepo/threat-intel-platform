"use client";

import { LOCALE_LABEL, SUPPORTED_LOCALES, type SupportedLocale } from "@/lib/i18n/locales";
import { useLocale } from "@/components/i18n/locale-provider";
import { cn } from "@/lib/utils";

export function LanguageSetting({
  className,
  compact = false,
}: {
  className?: string;
  compact?: boolean;
}) {
  const { locale, setLocale, t, accountLocaleSynced } = useLocale();

  return (
    <div className={cn(className)}>
      {!compact ? (
        <>
          <h2 className="text-[13px] uppercase tracking-[0.14em] text-[#D6D8D8]/55">
            {t("account.language.title")}
          </h2>
          <p className="mt-2 text-[14px] text-[#D6D8D8]/70">{t("account.language.description")}</p>
        </>
      ) : null}
      <div className={cn("flex flex-col gap-1.5", !compact && "mt-3")}>
        {SUPPORTED_LOCALES.map((code) => (
          <label
            key={code}
            className={cn(
              "flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-[13px] transition-colors",
              locale === code
                ? "border-white/20 bg-white/[0.06] text-[#D6D8D8]"
                : "border-white/10 bg-transparent text-[#D6D8D8]/75 hover:border-white/15 hover:bg-white/[0.03]"
            )}
          >
            <input
              type="radio"
              name="locale"
              value={code}
              checked={locale === code}
              onChange={() => setLocale(code as SupportedLocale)}
              className="accent-[#D6D8D8]"
            />
            {LOCALE_LABEL[code]}
          </label>
        ))}
      </div>
      {!compact ? (
        <p className="mt-3 text-[12px] text-[#D6D8D8]/55">
          {accountLocaleSynced
            ? t("account.language.accountNote")
            : t("account.language.deviceNote")}
        </p>
      ) : null}
    </div>
  );
}
