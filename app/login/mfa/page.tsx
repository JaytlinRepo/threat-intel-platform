import { Suspense } from "react";
import { redirect } from "next/navigation";
import { MfaChallengeForm } from "@/components/auth/mfa-challenge-form";
import { inAppMfaEnabled } from "@/lib/auth/mfa-required";

export const dynamic = "force-dynamic";

export default function MfaPage() {
  if (!inAppMfaEnabled()) redirect("/login");
  return (
    <Suspense fallback={null}>
      <MfaChallengeForm />
    </Suspense>
  );
}
