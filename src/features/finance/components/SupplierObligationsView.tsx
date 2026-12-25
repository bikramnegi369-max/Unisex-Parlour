"use client";

import React from "react";
import { useFinancialAlerts } from "../hooks";
import { useProcurementOverview } from "@/features/procurement/hooks/useProcurement";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { hasPermission } from "@/lib/permissions";
import { formatCurrency } from "@/lib/formatters";
import { Button } from "@/components/ui/button";
import { RefreshButton, FinanceShimmerBar } from "./RefreshButton";
import Link from "next/link";
import {
  Truck,
  ExternalLink,
  ShieldCheck,
  AlertCircle,
  Info,
  Package,
  Layers,
} from "lucide-react";

export default function SupplierObligationsView() {
  const { user } = useAuth();
  const canViewProcurement = hasPermission(user, "procurement.orders.view");
  const {
    data: alerts,
    isLoading: alertsLoading,
    isFetching: alertsFetching,
    refetch: refetchAlerts,
  } = useFinancialAlerts();
  const {
    data: procurementOverview,
    isLoading: procurementLoading,
    isFetching: procurementFetching,
    refetch: refetchProcurement,
  } = useProcurementOverview(undefined, canViewProcurement);
  const isFetching = alertsFetching || procurementFetching;
  const isBackgroundRefreshing =
    isFetching && !alertsLoading && !procurementLoading;

  const supplierPayables =
    alerts?.outstandingSupplierInvoices?.totalUnpaidAmount ??
    procurementOverview?.outstandingSupplierBalance ??
    0;
  const supplierInvoicesCount =
    alerts?.outstandingSupplierInvoices?.count ??
    procurementOverview?.unpaidInvoicesCount ??
    0;

  return (
    <div className="relative space-y-6" aria-busy={isFetching}>
      <FinanceShimmerBar active={isBackgroundRefreshing} />
      {/* Header Overview Card */}
      <div className="p-5 rounded-2xl bg-card border border-border shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-foreground">
              Supplier Accounts Payable
            </span>
            <span className="text-[10px] bg-muted px-2 py-0.5 rounded-full text-muted-foreground font-mono">
              Procurement & Inventory
            </span>
          </div>
          <div className="text-3xl font-extrabold font-mono text-foreground tracking-tight">
            {alertsLoading || procurementLoading
              ? "..."
              : formatCurrency(supplierPayables)}
          </div>
          <p className="text-xs text-muted-foreground">
            Authoritatively aggregated from verified Procurement invoices and
            outstanding vendor balances.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <RefreshButton
            onRefresh={() =>
              Promise.all(
                canViewProcurement
                  ? [refetchAlerts(), refetchProcurement()]
                  : [refetchAlerts()],
              )
            }
            isFetching={isFetching}
            successMessage="Supplier obligations refreshed"
            errorMessage="Failed to refresh supplier obligations. Please try again."
          />
          {supplierPayables === 0 ? (
            <div className="flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400 font-semibold bg-emerald-500/10 px-3.5 py-2 rounded-xl">
              <ShieldCheck className="h-4 w-4" />
              All supplier invoices fully settled
            </div>
          ) : (
            <div className="flex items-center gap-1.5 text-xs text-amber-600 dark:text-amber-400 font-semibold bg-amber-500/10 px-3.5 py-2 rounded-xl">
              <AlertCircle className="h-4 w-4" />
              {supplierInvoicesCount} invoices pending payment
            </div>
          )}
        </div>
      </div>

      {/* Plain-Language Double-Counting Notice */}
      <div className="bg-primary/5 border border-primary/20 rounded-2xl p-4 text-xs text-foreground flex items-start gap-3">
        <Info className="h-5 w-5 text-primary shrink-0 mt-0.5" />
        <div className="space-y-1">
          <span className="font-bold text-foreground">
            How Supplier Bills Affect Your Profit
          </span>
          <p className="text-muted-foreground text-xs leading-relaxed">
            Stock and supply purchases from vendors are tracked here as unpaid
            bills—not counted as day-to-day operating expenses—so they
            aren&apos;t counted twice in your profit report. Everyday non-stock
            costs like cleaning, plumbing, or salon repairs still show up under
            Operating Expenses.
          </p>
        </div>
      </div>

      {/* Action and Detail Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="p-5 rounded-2xl bg-card border border-border shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-border/60 pb-3">
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400">
                <Truck className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-foreground">
                  Vendor Obligations Register
                </h3>
                <span className="text-[11px] text-muted-foreground">
                  Outstanding bills by vendor
                </span>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex justify-between items-baseline">
              <span className="text-xs text-muted-foreground">
                Unpaid Invoices Total:
              </span>
              <span className="text-xl font-bold font-mono text-foreground">
                {formatCurrency(supplierPayables)}
              </span>
            </div>
            <div className="flex justify-between items-center text-xs">
              <span className="text-muted-foreground">
                Invoices Awaiting Payment:
              </span>
              <span className="font-semibold text-foreground">
                {supplierInvoicesCount}
              </span>
            </div>
            <p className="text-[11px] text-muted-foreground pt-2 border-t border-border/40">
              Formula: Σ (totalAmount - amountPaid) across unpaid/partially-paid
              supplier invoices.
            </p>
          </div>

          <div className="pt-2">
            <Link href="/procurement">
              <Button className="w-full text-xs font-semibold gap-2">
                Open Procurement & Invoices Register
                <ExternalLink className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-card border border-border shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-border/60 pb-3">
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400">
                <Layers className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-foreground">
                  Cash Disbursement Audit Path
                </h3>
                <span className="text-[11px] text-muted-foreground">
                  Supplier payment trace
                </span>
              </div>
            </div>
          </div>

          <div className="space-y-3 text-xs text-muted-foreground">
            <p>
              When supplier bills are paid, those payments are logged as
              supplier payment records.
            </p>
            <p>
              These records immediately surface in the{" "}
              <strong>Financial Transactions Register</strong> as verified cash
              outflows with full voucher and invoice tracking.
            </p>
            <div className="pt-2">
              <Link href="/procurement?tab=purchase-orders">
                <Button
                  variant="outline"
                  className="w-full text-xs font-semibold gap-2"
                >
                  View Purchase Orders & Goods Receipt
                  <Package className="h-3.5 w-3.5" />
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
