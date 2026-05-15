// /home redirects to /dashboards?view=24h. The morning surface (triage queue +
// IR coverage + your-work card + disposition outcomes chart) is now the
// 24-hour analyst tab of the unified Dashboards destination, alongside the
// 7-day CTI-lead and 30/90-day executive views (§10.1).

import { redirect } from "next/navigation";

export default function HomeRedirect() {
  redirect("/dashboards?view=24h");
}
