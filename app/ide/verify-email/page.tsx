import { Suspense } from "react";
import IdeVerifyEmailForm from "./verify-email-form";

export const dynamic = "force-dynamic";

export default function IdeVerifyEmailPage() {
  return (
    <Suspense fallback={null}>
      <IdeVerifyEmailForm />
    </Suspense>
  );
}
