"use client";
import { useEffect, useState } from "react";

// Defers rendering until after hydration. Used by the (app) layout because
// scoring (computeVerdict / computeRelevance) and relative-time formatters
// read `Date.now()`, so server and client renders disagree and React throws
// a hydration mismatch. Rendering only on the client sidesteps the issue.
export function ClientOnly({ children }: { children: React.ReactNode }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return null;
  return <>{children}</>;
}
