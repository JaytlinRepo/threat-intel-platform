"use client";

import { useEffect, useState } from "react";
import { readAssocPalette, type AssocPalette } from "@/lib/ide/assoc-graph-theme";

/** Live theme palette for the association graph — re-reads when `html` flips light/dark. */
export function useAssocPalette(): AssocPalette {
  const [palette, setPalette] = useState<AssocPalette>(() => readAssocPalette());

  useEffect(() => {
    const update = () => setPalette(readAssocPalette());
    update(); // resolve real values after mount (SSR returned fallbacks)
    const observer = new MutationObserver(update);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    return () => observer.disconnect();
  }, []);

  return palette;
}
