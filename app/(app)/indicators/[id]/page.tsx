"use client";
import { useEffect } from "react";
import { useParams, useRouter } from "next/navigation";

export default function IndicatorDeepRedirect() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  useEffect(() => {
    router.replace(`/workbench/indicators/${id}`);
  }, [id, router]);
  return null;
}
