import { TopNav } from "@/components/shell/top-nav";
import { ClientOnly } from "@/components/util/client-only";
import { PersistenceHydrator } from "@/components/persistence/persistence-hydrator";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen flex flex-col bg-card">
      <TopNav />
      <main className="flex-1 px-6 py-10 md:px-10 md:py-12">
        <ClientOnly>
          <PersistenceHydrator />
          {children}
        </ClientOnly>
      </main>
    </div>
  );
}
