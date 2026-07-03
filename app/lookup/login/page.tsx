import { Suspense } from "react";
import IdeLoginForm from "./login-form";

export const dynamic = "force-dynamic";

export default function IdeLoginPage() {
  return (
    <Suspense fallback={null}>
      <IdeLoginForm />
    </Suspense>
  );
}
