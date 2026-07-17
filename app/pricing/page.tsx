import type { Metadata } from "next";
import { PricingPage } from "@/components/landing/pricing-page";
import { BRAND_NAME } from "@/lib/brand";

export const metadata: Metadata = {
  title: `Pricing · ${BRAND_NAME}`,
  description:
    "Lookup Free, Pro, and Max for individual indicator research. Enterprise Pro and Max per seat for the full SOC platform.",
};

export default function PricingRoute() {
  return <PricingPage />;
}
