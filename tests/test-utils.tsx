import { TooltipProvider } from "@/components/ui/tooltip";
import type { ReactElement } from "react";

export function withProviders(ui: ReactElement) {
  return <TooltipProvider delayDuration={0}>{ui}</TooltipProvider>;
}
