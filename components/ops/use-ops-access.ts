"use client";

import { useEffect, useState } from "react";
import { getOpsAccessAction } from "@/lib/ops/access-actions";

export function useOpsAccess(userId: string | undefined) {
  const [access, setAccess] = useState<Awaited<ReturnType<typeof getOpsAccessAction>> | null>(
    null
  );
  const [loading, setLoading] = useState(Boolean(userId));

  useEffect(() => {
    if (!userId) {
      setAccess(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    void getOpsAccessAction({ userId })
      .then((result) => {
        setAccess(result);
        setLoading(false);
      })
      .catch(() => {
        setAccess(null);
        setLoading(false);
      });
  }, [userId]);

  return { access, loading };
}
