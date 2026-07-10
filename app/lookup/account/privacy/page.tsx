"use client";

import {
  AccountLegalDocument,
  AccountLegalRelatedLinks,
  LOOKUP_ACCOUNT_PRIVACY_RELATED,
} from "@/components/ide/account/account-legal-document";
import { useLocale } from "@/components/i18n/locale-provider";

export default function AccountPrivacyPage() {
  const { t } = useLocale();

  return (
    <div className="space-y-6">
      <AccountLegalDocument documentId="privacy" />
      <AccountLegalRelatedLinks
        ids={LOOKUP_ACCOUNT_PRIVACY_RELATED}
        title={t("account.privacy.relatedTitle")}
      />
    </div>
  );
}
