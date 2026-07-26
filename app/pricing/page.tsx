import type { Metadata } from "next";
import { PricingPage } from "@/components/landing/pricing-page";
import { BRAND_NAME } from "@/lib/brand";

export const metadata: Metadata = {
  title: `Pricing · ${BRAND_NAME}`,
  description:
    "Lookup Free and Analyst for individual indicator research. Platform and Platform Scale for the full SOC — volume-pooled, unlimited users.",
};

export default function PricingRoute() {
  return <PricingPage />;
}
