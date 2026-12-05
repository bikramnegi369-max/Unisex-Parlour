import type { Metadata } from "next";
import LoyaltyDashboardPage from "@/features/loyalty/components/LoyaltyView";

export const metadata: Metadata = {
  title: "Loyalty Program | Unisex Parlour ERP",
  description:
    "Configure loyalty tiers, earning rules, point redemptions, and view customer loyalty ledgers.",
};

export default function LoyaltyPage() {
  return <LoyaltyDashboardPage />;
}
