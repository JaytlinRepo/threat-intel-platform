import { redirect } from "next/navigation";
import { LOOKUP_ACCOUNT_API_PATH } from "@/lib/lookup-product";

/** Legacy path — API & MCP now lives under Connections → Directory. */
export default function AccountApiRedirectPage() {
  redirect(LOOKUP_ACCOUNT_API_PATH);
}
