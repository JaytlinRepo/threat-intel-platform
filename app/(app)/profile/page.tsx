// /profile now redirects to /profile/account — the new canonical home for
// personal identity. Account is the first item in the sidebar.

import { redirect } from "next/navigation";

export default function ProfileIndex() {
  redirect("/profile/account");
}
