import { redirect } from "next/navigation";

/** Former Workbench sub-tab — IRE is a top-level nav destination at /ire. */
export default function WorkbenchAnalystRedirectPage() {
  redirect("/ire");
}
