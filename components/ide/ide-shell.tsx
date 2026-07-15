import { BrandMarkLink } from "@/components/shell/brand-mark";
import { LOOKUP_HOME_PATH } from "@/lib/lookup-product";

/** Minimal branded chrome for pre-auth Lookup pages (login, verify-email). */
export function IdeShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-screen flex-col overflow-hidden bg-transparent text-foreground">
      <header className="flex h-14 shrink-0 items-center border-b border-foreground/10 px-4 md:px-6">
        <BrandMarkLink href={LOOKUP_HOME_PATH} />
      </header>
      <div className="min-h-0 flex-1 overflow-hidden">{children}</div>
    </div>
  );
}
