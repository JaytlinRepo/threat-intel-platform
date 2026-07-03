import Link from "next/link";
import { BRAND_WORDMARK } from "@/lib/brand";

/** Minimal branded chrome for pre-auth IDE pages (login, verify-email). */
export function IdeShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-screen flex-col overflow-hidden bg-card text-[#D6D8D8]">
      <header className="flex h-14 shrink-0 items-center border-b border-white/10 px-4 md:px-6">
        <Link href="/ide" className="text-sm font-semibold tracking-[0.06em]">
          {BRAND_WORDMARK}
        </Link>
      </header>
      <div className="min-h-0 flex-1 overflow-hidden">{children}</div>
    </div>
  );
}
