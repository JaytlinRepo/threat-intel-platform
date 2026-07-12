import { redirect } from "next/navigation";

/** Alias for the Lookup user guide. */
export default function DocsLookupRedirect() {
  redirect("/docs");
}
