"use client";

import {
  AccountLegalDocument,
  AccountLegalRelatedLinks,
  LOOKUP_ACCOUNT_LEGAL_RELATED,
} from "@/components/ide/account/account-legal-document";
import { useLocale } from "@/components/i18n/locale-provider";

export default function AccountLegalPage() {
  const { t } = useLocale();

  return (
    <div className="space-y-6">
      <AccountLegalDocument documentId="terms" />
      <AccountLegalRelatedLinks
        ids={LOOKUP_ACCOUNT_LEGAL_RELATED}
        title={t("account.legal.relatedTitle")}
      />
    </div>
  );
}
