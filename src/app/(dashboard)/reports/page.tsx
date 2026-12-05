import type { Metadata } from "next";
import ReportsView from "@/features/reports/components/ReportsView";

export const metadata: Metadata = {
  title: "Reports & Analytics | Unisex Parlour ERP",
  description:
    "Analyze revenue, staff performance, customer retention, service analytics, and inventory reports.",
};

export default function ReportsPage() {
  return <ReportsView />;
}
