import { redirect } from "next/navigation";

export default function IdeComparePage() {
  redirect("/ide?mode=compare");
}
