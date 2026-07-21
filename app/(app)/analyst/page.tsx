import { redirect } from "next/navigation";

/** Former route — IRE (Individual Research Environment) lives at /ire. */
export default function AnalystRedirectPage() {
  redirect("/ire");
}
