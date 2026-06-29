import { redirect } from "next/navigation";

// Closed-loop disposition is currently surfaced per-indicator (see the indicator
// detail panel). The standalone /disposition dashboard will be re-introduced
// later — likely as a Home widget or Workbench tab.
export default function DispositionRedirect() {
  redirect("/home");
}
