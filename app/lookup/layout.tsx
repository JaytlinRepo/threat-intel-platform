import { Suspense } from "react";
import { headers } from "next/headers";
import { LookupLocaleProvider } from "@/components/ide/lookup-locale-provider";
import { SessionHydrator } from "@/components/auth/session-hydrator";
import {
  enforceLegalAcceptance,
  isLegalAcceptanceBypassPath,
} from "@/lib/legal/enforce-acceptance";

export const dynamic = "force-dynamic";

export default async function IdeRootLayout({ children }: { children: React.ReactNode }) {
  const headerList = headers();
  const pathname = headerList.get("x-pathname") ?? "/lookup";
  const search = headerList.get("x-search") ?? "";
  if (!isLegalAcceptanceBypassPath(pathname)) {
    await enforceLegalAcceptance(`${pathname}${search}`);
  }

  return (
    <Suspense fallback={null}>
      <LookupLocaleProvider>
        <SessionHydrator />
        {children}
      </LookupLocaleProvider>
    </Suspense>
  );
}
