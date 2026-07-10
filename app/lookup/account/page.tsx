import { redirect } from "next/navigation";
import { LOOKUP_ACCOUNT_USAGE_PATH } from "@/lib/lookup-product";

export default function AccountIndexPage() {
  redirect(LOOKUP_ACCOUNT_USAGE_PATH);
}
