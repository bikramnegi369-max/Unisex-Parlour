import React from "react";
import type { Metadata } from "next";
import CustomerDetailsPage from "@/features/customers/components/CustomerDetailsPage";

interface PageProps {
  params: Promise<{ customerId: string }>;
}

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { customerId } = await params;
  return {
    title: "Customer Details | Unisex Parlour ERP",
    description: `Enterprise customer profile, billing history, loyalty points, subscriptions, memberships, and preferences for customer ${customerId}.`,
    robots: {
      index: false,
      follow: false,
      nocache: true,
      googleBot: {
        index: false,
        follow: false,
        noimageindex: true,
      },
    },
    openGraph: {
      title: "Customer Profile & Memberships | Unisex Parlour ERP",
      description:
        "Enterprise customer directory, billing ledger, loyalty, subscriptions, and memberships.",
      type: "website",
    },
  };
}

export default async function Page({ params }: PageProps) {
  const { customerId } = await params;
  return <CustomerDetailsPage customerId={customerId} />;
}
