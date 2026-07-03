import Link from "next/link";
import { LOOKUP_HOME_PATH, LOOKUP_WORDMARK } from "@/lib/lookup-product";

/** Minimal branded chrome for pre-auth Lookup pages (login, verify-email). */
export function IdeShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-screen flex-col overflow-hidden bg-card text-[#D6D8D8]">
      <header className="flex h-14 shrink-0 items-center border-b border-white/10 px-4 md:px-6">
        <Link href={LOOKUP_HOME_PATH} className="text-sm font-semibold tracking-[0.14em]">
          {LOOKUP_WORDMARK}
        </Link>
      </header>
      <div className="min-h-0 flex-1 overflow-hidden">{children}</div>
    </div>
  );
}
