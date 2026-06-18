"use client";

import { useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";

// Back-compat redirect — search merged into Indicators tab.
export default function WorkbenchSearchRedirect() {
  const router = useRouter();
  const params = useSearchParams();

  useEffect(() => {
    const qs = params.toString();
    router.replace(`/workbench/indicators${qs ? `?${qs}` : ""}`);
  }, [router, params]);

  return null;
}
