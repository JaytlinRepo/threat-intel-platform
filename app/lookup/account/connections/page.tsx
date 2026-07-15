"use client";

import { Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { BookMarked, KeyRound, Puzzle } from "lucide-react";
import { AccountApiMcpSection } from "@/components/ide/account/account-api-mcp-section";
import { AccountConnectorsGallery } from "@/components/ide/account/account-connectors-gallery";
import { AccountSkillsSection } from "@/components/ide/account/account-skills-section";
import { LOOKUP_ACCOUNT_CONNECTIONS_PATH } from "@/lib/lookup-product";
import { cn } from "@/lib/utils";

type DirectorySection = "skills" | "connectors" | "api";

function resolveSection(raw: string | null): DirectorySection {
  if (raw === "connectors") return "connectors";
  if (raw === "api") return "api";
  return "skills";
}

function AccountConnectionsDirectory() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const section = resolveSection(searchParams.get("section"));

  function setSection(next: DirectorySection) {
    router.replace(`${LOOKUP_ACCOUNT_CONNECTIONS_PATH}?section=${next}`);
  }

  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
      <aside className="w-full shrink-0 sm:w-40">
        <div className="mb-2 text-[11px] uppercase tracking-[0.14em] text-foreground/50">
          Directory
        </div>
        <nav aria-label="Directory" className="flex gap-1 sm:flex-col">
          <button
            type="button"
            onClick={() => setSection("skills")}
            className={cn(
              "flex flex-1 items-center gap-2 rounded-md px-2.5 py-2 text-left text-[13px] transition-colors sm:flex-none",
              section === "skills"
                ? "bg-foreground/[0.08] text-foreground"
                : "text-foreground/70 hover:bg-foreground/[0.06] hover:text-foreground"
            )}
          >
            <BookMarked className="h-3.5 w-3.5 opacity-70" />
            Skills
          </button>
          <button
            type="button"
            onClick={() => setSection("connectors")}
            className={cn(
              "flex flex-1 items-center gap-2 rounded-md px-2.5 py-2 text-left text-[13px] transition-colors sm:flex-none",
              section === "connectors"
                ? "bg-foreground/[0.08] text-foreground"
                : "text-foreground/70 hover:bg-foreground/[0.06] hover:text-foreground"
            )}
          >
            <Puzzle className="h-3.5 w-3.5 opacity-70" />
            Connectors
          </button>
          <button
            type="button"
            onClick={() => setSection("api")}
            className={cn(
              "flex flex-1 items-center gap-2 rounded-md px-2.5 py-2 text-left text-[13px] transition-colors sm:flex-none",
              section === "api"
                ? "bg-foreground/[0.08] text-foreground"
                : "text-foreground/70 hover:bg-foreground/[0.06] hover:text-foreground"
            )}
          >
            <KeyRound className="h-3.5 w-3.5 opacity-70" />
            API & MCP
          </button>
        </nav>
      </aside>

      <div className="min-w-0 flex-1">
        {section === "skills" ? (
          <AccountSkillsSection />
        ) : section === "connectors" ? (
          <AccountConnectorsGallery />
        ) : (
          <AccountApiMcpSection />
        )}
      </div>
    </div>
  );
}

export default function AccountConnectionsPage() {
  return (
    <Suspense
      fallback={
        <div className="text-[13px] text-foreground/50">Loading directory…</div>
      }
    >
      <AccountConnectionsDirectory />
    </Suspense>
  );
}
