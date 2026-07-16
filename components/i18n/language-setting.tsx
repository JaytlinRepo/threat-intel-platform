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
          <h2 className="text-[13px] uppercase tracking-[0.14em] text-foreground/55">
            {t("account.language.title")}
          </h2>
          <p className="mt-2 text-[14px] text-foreground/70">{t("account.language.description")}</p>
        </>
      ) : null}
      <div className={cn("flex flex-col gap-1.5", !compact && "mt-3")}>
        {SUPPORTED_LOCALES.map((code) => (
          <label
            key={code}
            className={cn(
              "flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-[13px] transition-colors",
              locale === code
                ? "border-foreground/20 bg-foreground/[0.06] dark:bg-black/40 text-foreground"
                : "border-foreground/10 bg-transparent text-foreground/75 hover:border-foreground/15 hover:bg-foreground/[0.03]"
            )}
          >
            <input
              type="radio"
              name="locale"
              value={code}
              checked={locale === code}
              onChange={() => setLocale(code as SupportedLocale)}
              className="accent-foreground"
            />
            {LOCALE_LABEL[code]}
          </label>
        ))}
      </div>
      {!compact ? (
        <p className="mt-3 text-[12px] text-foreground/55">
          {accountLocaleSynced
            ? t("account.language.accountNote")
            : t("account.language.deviceNote")}
        </p>
      ) : null}
    </div>
  );
}
