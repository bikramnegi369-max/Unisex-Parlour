import { Suspense } from "react";
import type { Metadata } from "next";
import ReportsView from "@/features/reports/components/ReportsView";

export const metadata: Metadata = {
  title: "Reports & Analytics | Unisex Parlour ERP",
  description:
    "Analyze revenue, staff performance, customer retention, service analytics, and inventory reports.",
};

export default function ReportsPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-6 p-6">
          <div className="h-24 animate-pulse rounded-2xl bg-muted/40" />
          <div className="h-16 animate-pulse rounded-xl bg-muted/40" />
        </div>
      }
    >
      <ReportsView />
    </Suspense>
  );
}
