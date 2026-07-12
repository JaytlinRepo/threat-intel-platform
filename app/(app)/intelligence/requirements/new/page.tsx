"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useStore } from "@/lib/store";
import { RequirementForm } from "@/components/intelligence/requirement-form";
import { TooltipInfo } from "@/components/ui/tooltip-info";
import { ArrowLeft } from "lucide-react";

export default function NewRequirementPage() {
  const router = useRouter();
  const users = useStore((s) => s.users);
  const currentUser = useStore((s) => s.currentUser());
  const addIntelligenceRequirement = useStore((s) => s.addIntelligenceRequirement);

  if (currentUser.role !== "admin") {
    return (
      <div className="space-y-4">
        <Link
          href="/intelligence/requirements"
          className="inline-flex items-center gap-1.5 text-[14px] text-[#D6D8D8]/70 hover:text-[#D6D8D8]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to requirements
        </Link>
        <p className="text-[14px] text-[#D6D8D8]/70">
          Only admins can author intelligence requirements.
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Link
        href="/intelligence/requirements"
        className="inline-flex items-center gap-1.5 text-[14px] text-[#D6D8D8]/70 hover:text-[#D6D8D8]"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Intelligence requirements
      </Link>

      <header>
        <div className="flex items-center gap-2">
          <h2 className="text-[20px] font-medium text-[#D6D8D8]">Add requirement</h2>
          <TooltipInfo>
            Define what your CTI team is tasked to track. After saving, author a match rule so
            indicators can be scored against it.
          </TooltipInfo>
        </div>
      </header>

      <RequirementForm
        users={users}
        submitLabel="Create requirement"
        initial={{
          pir: "",
          description: "",
          priority: "p1",
          owner: currentUser.id,
          active: true,
        }}
        onCancel={() => router.push("/intelligence/requirements")}
        onSubmit={(values) => {
          const ir = addIntelligenceRequirement(values);
          router.push(`/intelligence/requirements/${ir.id}`);
        }}
      />
    </div>
  );
}
