import { IdeAppShell } from "@/components/ide/ide-app-shell";

export default function IdeWorkspaceLayout({ children }: { children: React.ReactNode }) {
  return <IdeAppShell>{children}</IdeAppShell>;
}
