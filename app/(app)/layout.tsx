import { Sidebar } from "@/components/shell/sidebar";
import { Topbar } from "@/components/shell/topbar";
import { ClientOnly } from "@/components/util/client-only";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen">
      <Sidebar />
      <div className="flex flex-1 flex-col min-w-0">
        <Topbar />
        <main className="flex-1 overflow-y-auto px-8 py-10 md:px-12 md:py-12">
          <ClientOnly>{children}</ClientOnly>
        </main>
      </div>
    </div>
  );
}
