import { Suspense } from "react";
import { VerifyAccountForm } from "@/components/ide/verify-account-form";

export const dynamic = "force-dynamic";

export default function LookupVerifyAccountPage() {
  return (
    <Suspense fallback={null}>
      <VerifyAccountForm />
    </Suspense>
  );
}
