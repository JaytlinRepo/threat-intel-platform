import { Suspense } from "react";
import { LegalAcceptForm } from "./legal-accept-form";

export default function LegalAcceptPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-transparent" />}>
      <LegalAcceptForm />
    </Suspense>
  );
}
