import { redirect } from "next/navigation";

// Back-compat — submit moved to /profile/submit-indicator under My account.
export default function SubmitRedirect() {
  redirect("/profile/submit-indicator");
}
