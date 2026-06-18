import { TopNav } from "@/components/shell/top-nav";
import { EntityOverlayProvider } from "@/components/shell/entity-overlay";
import { ClientOnly } from "@/components/util/client-only";
import { DemoDataHydrator } from "@/components/demo/demo-data-hydrator";
import { PersistenceHydrator } from "@/components/persistence/persistence-hydrator";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <EntityOverlayProvider>
      <div className="min-h-screen flex flex-col bg-card">
        <TopNav />
        <main className="flex-1 px-6 py-10 md:px-10 md:py-12">
          <ClientOnly>
            <PersistenceHydrator />
            <DemoDataHydrator />
            {children}
          </ClientOnly>
        </main>
      </div>
    </EntityOverlayProvider>
  );
}
