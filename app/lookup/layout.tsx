import { Suspense } from "react";
import { LookupLocaleProvider } from "@/components/ide/lookup-locale-provider";
import { SessionHydrator } from "@/components/auth/session-hydrator";

export const dynamic = "force-dynamic";

export default function IdeRootLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={null}>
      <LookupLocaleProvider>
        <SessionHydrator />
        {children}
      </LookupLocaleProvider>
    </Suspense>
  );
}
