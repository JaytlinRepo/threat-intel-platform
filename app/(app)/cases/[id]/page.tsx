"use client";
import { useEffect } from "react";
import { useParams, useRouter } from "next/navigation";

export default function CaseDeepRedirect() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  useEffect(() => {
    router.replace(`/workbench/cases?selected=${id}`);
  }, [id, router]);
  return null;
}
