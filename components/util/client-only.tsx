"use client";
import { useEffect, useState } from "react";

// Defers rendering until after hydration. Used where server and client renders
// disagree (e.g. scoring and relative-time formatters that read `Date.now()`).
export function ClientOnly({ children }: { children: React.ReactNode }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return null;
  return <>{children}</>;
}
