import { redirect } from "next/navigation";

/** MCP docs live under the Lookup guide as a subsection. */
export default function LookupMcpDocsRedirectPage() {
  redirect("/docs#mcp");
}
