import { redirect } from "next/navigation";

// Default Intelligence destination — Threat groups, the most common reference surface.
export default function IntelligenceIndex() {
  redirect("/intelligence/threat-groups");
}
