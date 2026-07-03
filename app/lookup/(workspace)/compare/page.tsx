import { redirect } from "next/navigation";
import { LOOKUP_HOME_PATH } from "@/lib/lookup-product";

export default function LookupComparePage() {
  redirect(`${LOOKUP_HOME_PATH}?mode=compare`);
}
