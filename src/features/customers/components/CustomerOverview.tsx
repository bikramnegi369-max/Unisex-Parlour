"use client";

import React, { useState } from "react";
import type { Customer } from "../types/customer.types";
import { formatAddress } from "../types/customer.types";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatDate } from "@/lib/formatters";
import {
  User,
  Phone,
  Mail,
  Heart,
  Calendar,
  Sparkles,
  MapPin,
  AlertTriangle,
  ShieldAlert,
  Receipt,
  ArrowRight,
  CreditCard,
  Database,
  Server,
  Layers,
  Copy,
  Check,
  Clock,
} from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { formatCurrency } from "@/lib/formatters";
import { useInvoices } from "@/features/billing/hooks/useBillingQueries";
import {
  InvoiceStatusBadge,
  PaymentStatusBadge,
} from "@/features/billing/components/InvoiceStatusBadge";
import type { Invoice } from "@/features/billing/types/billing.types";

interface CustomerOverviewProps {
  customer: Customer;
  visitedBranchNames: string;
  onNavigateToBilling?: () => void;
}

export function CustomerOverview({
  customer,
  visitedBranchNames,
  onNavigateToBilling,
}: CustomerOverviewProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const copyToClipboard = (value: string, key: string) => {
    if (!value || value === "—") return;
    navigator.clipboard?.writeText(value);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1800);
  };

  const recordId = customer.id || (customer as { _id?: string })._id || "—";
  const orgId = customer.organizationId || "—";

  const { data: invoicesData, isLoading: isLoadingInvoices } = useInvoices({
    customerId: customer.id,
    limit: 5,
  });

  const recentInvoices = invoicesData?.data || [];
  const totalInvoicesCount = invoicesData?.meta?.total ?? recentInvoices.length;

  const formatDOB = (dob?: string | null) => {
    if (!dob) return "Not provided";
    return formatDate(dob, "dd MMMM yyyy"); // Outputs format like "31 July 2026"
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* 1. Do Not Contact Critical Alert */}
      {customer.doNotContact && (
        <div className="flex items-center gap-3 p-4 rounded-xl border border-destructive/30 bg-destructive/10 text-destructive text-sm font-semibold">
          <ShieldAlert className="h-5 w-5 shrink-0" />
          <div>
            <p className="font-bold uppercase tracking-wider text-[11px]">
              DO NOT CONTACT STATUS ACTIVE
            </p>
            <p className="text-xs font-normal text-destructive/90 mt-0.5">
              The customer has requested to opt out of outgoing communication
              campaigns.
            </p>
          </div>
        </div>
      )}

      {/* 2. Identity & Contact Profile */}
      <Card className="border border-border/80 shadow-sm">
        <CardHeader className="border-b border-border/85 bg-muted/5 py-4">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <User size={16} className="text-primary" />
            Identity & Contact Profile
          </CardTitle>
        </CardHeader>
        <CardContent className="p-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-6">
            <div className="flex items-start gap-3 min-w-0">
              <Phone
                size={16}
                className="text-muted-foreground shrink-0 mt-0.5"
              />
              <div className="min-w-0">
                <p className="text-[10px] uppercase font-semibold text-muted-foreground leading-none">
                  Phone Number
                </p>
                <a
                  href={`tel:${customer.phone}`}
                  className="text-sm font-medium mt-1.5 block hover:underline text-foreground wrap-break-word"
                >
                  {customer.phone}
                </a>
              </div>
            </div>

            <div className="flex items-start gap-3 min-w-0">
              <Phone
                size={16}
                className="text-muted-foreground shrink-0 mt-0.5"
              />
              <div className="min-w-0">
                <p className="text-[10px] uppercase font-semibold text-muted-foreground leading-none">
                  Alternate Phone
                </p>
                {customer.alternatePhone ? (
                  <a
                    href={`tel:${customer.alternatePhone}`}
                    className="text-sm font-medium mt-1.5 block hover:underline text-foreground wrap-break-word"
                  >
                    {customer.alternatePhone}
                  </a>
                ) : (
                  <p className="text-sm font-medium mt-1.5 text-muted-foreground">
                    —
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-start gap-3 min-w-0">
              <Mail
                size={16}
                className="text-muted-foreground shrink-0 mt-0.5"
              />
              <div className="min-w-0">
                <p className="text-[10px] uppercase font-semibold text-muted-foreground leading-none">
                  Email Address
                </p>
                {customer.email ? (
                  <a
                    href={`mailto:${customer.email}`}
                    className="text-sm font-medium mt-1.5 block hover:underline text-foreground break-all"
                  >
                    {customer.email}
                  </a>
                ) : (
                  <p className="text-sm font-medium mt-1.5 text-muted-foreground">
                    —
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-start gap-3 min-w-0">
              <Heart
                size={16}
                className="text-muted-foreground shrink-0 mt-0.5"
              />
              <div className="min-w-0">
                <p className="text-[10px] uppercase font-semibold text-muted-foreground leading-none">
                  Gender
                </p>
                <p className="text-sm font-medium mt-1.5 capitalize text-foreground wrap-break-word">
                  {customer.gender?.replace(/_/g, " ") || "—"}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 min-w-0">
              <Calendar
                size={16}
                className="text-muted-foreground shrink-0 mt-0.5"
              />
              <div className="min-w-0">
                <p className="text-[10px] uppercase font-semibold text-muted-foreground leading-none">
                  Date of Birth
                </p>
                <p
                  suppressHydrationWarning
                  className="text-sm font-medium mt-1.5 text-foreground wrap-break-word"
                >
                  {formatDOB(customer.dateOfBirth)}
                </p>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* 3. Recent Billing & Invoices Summary */}
      <Card className="border border-border/80 shadow-sm">
        <CardHeader className="border-b border-border/85 bg-muted/5 py-3 flex flex-row items-center justify-between">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <Receipt size={16} className="text-primary" />
            Recent Billing & Invoices
          </CardTitle>
          <div className="flex items-center gap-2">
            {onNavigateToBilling && (
              <Button
                variant="ghost"
                size="sm"
                onClick={onNavigateToBilling}
                className="h-7 text-xs text-primary hover:text-primary gap-1 px-2 cursor-pointer"
              >
                View all ({totalInvoicesCount})
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent className="p-4 sm:p-6">
          {isLoadingInvoices ? (
            <div className="space-y-2 py-2">
              {Array.from({ length: 3 }).map((_, idx) => (
                <div key={idx} className="h-10 bg-muted/60 animate-pulse rounded-md" />
              ))}
            </div>
          ) : recentInvoices.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-6 text-center">
              <div className="p-2.5 rounded-full bg-muted/50 text-muted-foreground mb-2">
                <Receipt className="h-5 w-5" />
              </div>
              <p className="text-xs font-medium text-foreground">No invoices generated yet</p>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                Billing records created at POS checkout will appear here.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-border/60">
              {recentInvoices.map((inv: Invoice) => (
                <div
                  key={inv.id}
                  className="py-3 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="p-2 rounded-lg bg-muted text-foreground shrink-0">
                      <CreditCard className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-foreground">
                          {inv.invoiceNumber}
                        </span>
                        <InvoiceStatusBadge status={inv.status} />
                        <PaymentStatusBadge status={inv.paymentStatus} />
                      </div>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        {formatDate(inv.createdAt, "dd MMM yyyy, hh:mm a")}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                    <div className="text-right">
                      <p className="font-bold text-foreground">
                        {formatCurrency(inv.payableAmount)}
                      </p>
                      {inv.amountDue > 0 ? (
                        <p className="text-[10px] font-semibold text-rose-600 dark:text-rose-400">
                          Due: {formatCurrency(inv.amountDue)}
                        </p>
                      ) : (
                        <p className="text-[10px] text-emerald-600 dark:text-emerald-400">
                          Paid
                        </p>
                      )}
                    </div>
                    <Link href={`/billing/${inv.id}`}>
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 px-2 text-xs"
                      >
                        View
                      </Button>
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* 4. Loyalty Program & CRM */}
      <Card className="border border-border/80 shadow-sm">
        <CardHeader className="border-b border-border/85 bg-muted/5 py-4">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <Sparkles size={16} className="text-primary" />
            Loyalty & Account
          </CardTitle>
        </CardHeader>
        <CardContent className="p-6">
          <div className="flex items-center justify-between border-b border-border/50 pb-4 mb-4">
            <div className="space-y-1">
              <div>
                <p className="text-[10px] uppercase font-semibold text-muted-foreground leading-none">
                  Spendable Loyalty Points
                </p>
                <p className="text-2xl font-bold text-primary mt-1">
                  {customer.loyaltyPoints ?? 0}
                </p>
              </div>
              {(customer.loyaltyPointsDebt ?? 0) > 0 && (
                <div className="mt-2 inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-400 text-xs font-semibold">
                  <span>Loyalty Debt: {customer.loyaltyPointsDebt} pts</span>
                </div>
              )}
            </div>
            <Badge
              variant="outline"
              className="bg-primary/5 text-primary border-primary/10 py-1 px-3 text-xs font-semibold"
            >
              Member
            </Badge>
          </div>
          {(customer.loyaltyPointsDebt ?? 0) > 0 && (
            <div className="p-3 mb-4 rounded-lg bg-amber-500/5 border border-amber-500/20 text-[11px] text-amber-800 dark:text-amber-300">
              <span className="font-semibold">Notice:</span> This account has an outstanding loyalty debt of {customer.loyaltyPointsDebt} points due to prior reversals/voids. Future earned points will offset this liability first before becoming spendable.
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <p className="text-[10px] uppercase font-semibold text-muted-foreground leading-none">
                Acquisition Source
              </p>
              <p className="text-sm font-medium mt-1.5 capitalize">
                {customer.acquisitionSource?.replace(/_/g, " ") || "walk_in"}
              </p>
            </div>
            <div>
              <p className="text-[10px] uppercase font-semibold text-muted-foreground leading-none">
                Referred By
              </p>
              <p className="text-sm font-medium mt-1.5 truncate">
                {typeof customer?.referredByCustomerId === "object" &&
                customer.referredByCustomerId !== null
                  ? customer.referredByCustomerId.name
                  : customer?.referredByCustomerId || "—"}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* 4. Physical Address & Branches */}
      <Card className="border border-border/80 shadow-sm">
        <CardHeader className="border-b border-border/85 bg-muted/5 py-4">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <MapPin size={16} className="text-primary" />
            Location & Branches
          </CardTitle>
        </CardHeader>
        <CardContent className="p-6 space-y-4">
          <div>
            <p className="text-[10px] uppercase font-semibold text-muted-foreground leading-none">
              Physical Address
            </p>
            <p className="text-sm font-medium mt-1.5">
              {formatAddress(customer.address) || "No address provided"}
            </p>
          </div>

          <div className="pt-4 border-t border-border/50">
            <p className="text-[10px] uppercase font-semibold text-muted-foreground leading-none">
              Visited Branches
            </p>
            <p className="text-sm font-medium mt-1.5 text-muted-foreground">
              {visitedBranchNames || "No visits registered in other branches"}
            </p>
          </div>
        </CardContent>
      </Card>

      {/* 5. Health & Sensitivities Card */}
      <Card className="border border-border/80 shadow-sm">
        <CardHeader className="border-b border-border/85 bg-muted/5 py-4">
          <CardTitle className="text-sm font-semibold flex items-center gap-2 text-destructive">
            <AlertTriangle size={16} className="text-destructive" />
            Health, Allergies & Sensitivities
          </CardTitle>
        </CardHeader>
        <CardContent className="p-6 grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <p className="text-[10px] uppercase font-semibold text-muted-foreground leading-none">
              Registered Allergies
            </p>
            <div className="flex flex-wrap gap-1.5 mt-2">
              {customer.allergies && customer.allergies.length > 0 ? (
                customer.allergies.map((allergy, idx) => (
                  <Badge
                    key={idx}
                    variant="destructive"
                    className="bg-destructive/10 text-destructive border-destructive/20"
                  >
                    {allergy}
                  </Badge>
                ))
              ) : (
                <p className="text-sm text-muted-foreground italic">
                  No registered allergies
                </p>
              )}
            </div>
          </div>

          <div>
            <p className="text-[10px] uppercase font-semibold text-muted-foreground leading-none">
              Sensitivities & Skin Concerns
            </p>
            <div className="flex flex-wrap gap-1.5 mt-2">
              {customer.sensitivities && customer.sensitivities.length > 0 ? (
                customer.sensitivities.map((sensitivity, idx) => (
                  <Badge
                    key={idx}
                    variant="outline"
                    className="bg-amber-500/10 text-amber-600 dark:text-amber-500 border-amber-500/20"
                  >
                    {sensitivity}
                  </Badge>
                ))
              ) : (
                <p className="text-sm text-muted-foreground italic">
                  No skin sensitivities recorded
                </p>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* 6. Enterprise System & Audit Metadata Card */}
      <Card className="border border-border/80 shadow-sm overflow-hidden bg-card">
        <CardHeader className="border-b border-border/80 bg-muted/20 py-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <CardTitle className="text-sm font-bold flex items-center gap-2 text-foreground">
                <Database size={16} className="text-primary" />
                Enterprise System & Audit Metadata
              </CardTitle>
              <p className="text-xs text-muted-foreground">
                Production database identifiers, tenant partition scopes, and immutable audit timestamps.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                variant="outline"
                className="bg-primary/5 text-primary border-primary/20 font-mono text-[11px]"
              >
                Multi-Tenant Scoped
              </Badge>
              <Badge
                variant={customer.isDeleted ? "destructive" : "outline"}
                className={`font-mono text-[11px] ${
                  !customer.isDeleted
                    ? "text-emerald-700 bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800"
                    : ""
                }`}
              >
                {customer.isDeleted ? "Soft Deleted" : "Active DB Entity"}
              </Badge>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-6 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="p-3.5 rounded-xl border border-border/70 bg-muted/10 space-y-2">
              <div className="flex items-center justify-between text-muted-foreground">
                <span className="text-[10px] uppercase font-bold tracking-wider flex items-center gap-1.5">
                  <Server size={13} className="text-primary" />
                  Database Record ID
                </span>
                <Badge variant="outline" className="text-[10px] font-mono px-1.5 py-0">
                  ObjectId
                </Badge>
              </div>
              <div className="flex items-center justify-between gap-2 pt-0.5">
                <span className="font-mono text-xs font-semibold text-foreground break-all select-all" title={recordId}>
                  {recordId}
                </span>
                {recordId !== "—" && (
                  <button
                    type="button"
                    onClick={() => copyToClipboard(recordId, "meta-recordId")}
                    className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors shrink-0"
                    title="Copy Record ID"
                  >
                    {copiedKey === "meta-recordId" ? (
                      <Check size={14} className="text-emerald-500" />
                    ) : (
                      <Copy size={14} />
                    )}
                  </button>
                )}
              </div>
            </div>

            <div className="p-3.5 rounded-xl border border-border/70 bg-muted/10 space-y-2">
              <div className="flex items-center justify-between text-muted-foreground">
                <span className="text-[10px] uppercase font-bold tracking-wider flex items-center gap-1.5">
                  <Layers size={13} className="text-primary" />
                  Organization Tenant ID
                </span>
                <Badge variant="outline" className="text-[10px] font-mono px-1.5 py-0">
                  Partition
                </Badge>
              </div>
              <div className="flex items-center justify-between gap-2 pt-0.5">
                <span className="font-mono text-xs font-semibold text-foreground break-all select-all" title={orgId}>
                  {orgId}
                </span>
                {orgId !== "—" && (
                  <button
                    type="button"
                    onClick={() => copyToClipboard(orgId, "meta-orgId")}
                    className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors shrink-0"
                    title="Copy Organization ID"
                  >
                    {copiedKey === "meta-orgId" ? (
                      <Check size={14} className="text-emerald-500" />
                    ) : (
                      <Copy size={14} />
                    )}
                  </button>
                )}
              </div>
            </div>

            <div className="p-3.5 rounded-xl border border-border/70 bg-muted/10 space-y-2">
              <div className="flex items-center justify-between text-muted-foreground">
                <span className="text-[10px] uppercase font-bold tracking-wider flex items-center gap-1.5">
                  <Clock size={13} className="text-primary" />
                  Audit Timestamps
                </span>
              </div>
              <div className="space-y-1 text-xs">
                <div className="flex justify-between gap-2">
                  <span className="text-muted-foreground">Created:</span>
                  <span className="font-mono font-medium">
                    {customer.createdAt ? formatDate(customer.createdAt, "dd MMM yyyy, hh:mm a") : "—"}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-muted-foreground">Updated:</span>
                  <span className="font-mono font-medium">
                    {customer.updatedAt ? formatDate(customer.updatedAt, "dd MMM yyyy, hh:mm a") : "—"}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
