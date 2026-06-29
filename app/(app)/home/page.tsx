// /home redirects to /dashboards?view=24h. The analyst morning surface (priority
// queue, disposition outcomes, IR coverage, model health) lives on the Now tab
// of the unified Dashboards destination alongside Patterns and Trends (§10.1).

import { redirect } from "next/navigation";

export default function HomeRedirect() {
  redirect("/dashboards?view=24h");
}
