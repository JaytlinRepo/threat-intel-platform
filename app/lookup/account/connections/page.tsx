import { AccountConnectorsGallery } from "@/components/ide/account/account-connectors-gallery";
import { AccountMcpSection } from "@/components/ide/account/account-mcp-section";

export default function AccountConnectionsPage() {
  return (
    <div className="space-y-4">
      <AccountConnectorsGallery />
      <AccountMcpSection />
    </div>
  );
}
