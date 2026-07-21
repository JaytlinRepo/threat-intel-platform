import { redirect } from "next/navigation";

/** Watchlists tab retired — IRE is the personal investigation space. */
export default function WorkbenchWatchlistsRedirectPage() {
  redirect("/ire");
}
