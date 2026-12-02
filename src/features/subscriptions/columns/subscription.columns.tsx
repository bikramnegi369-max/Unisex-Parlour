import React from "react";
import Link from "next/link";
import { type ColumnDef } from "@tanstack/react-table";
import { formatCurrency, formatDate } from "@/lib/formatters";
import { Eye, Edit, Ban, Gift, Building2, User, Users, RefreshCw, Receipt, PlusCircle, FileText } from "lucide-react";
import type { Subscription } from "../types/subscription.types";
import { SubscriptionStatusBadge , SubscriptionPaymentBadge} from "../components/SubscriptionStatusBadge";

interface SubscriptionColumnsOptions {
  onView: (subscription: Subscription) => void;
  onEdit: (subscription: Subscription) => void;
  onCancel: (subscription: Subscription) => void;
  onRedeem: (subscription: Subscription) => void;
  onRenew?: (subscription: Subscription) => void;
  onGenerateInvoice?: (subscription: Subscription) => void;
  isGeneratingInvoice?: boolean;
  canView: boolean;
  canEdit: boolean;
  canCancel: boolean;
  canRedeem: boolean;
  canRenew?: boolean;
  canGenerateInvoice?: boolean;
  getBranchName: (branchId: string) => string;
}

export const getSubscriptionColumns = ({
  onView,
  onEdit,
  onCancel,
  onRedeem,
  onRenew,
  onGenerateInvoice,
  isGeneratingInvoice = false,
  canView,
  canEdit,
  canCancel,
  canRedeem,
  canRenew = false,
  canGenerateInvoice = false,
  getBranchName,
}: SubscriptionColumnsOptions): ColumnDef<Subscription>[] => [
  {
    accessorKey: "subscriptionCode",
    header: "Code",
    cell: ({ row }) => {
      const sub = row.original;
      return (
        <div className="flex flex-col min-w-36 whitespace-nowrap">
          <span
            className="font-mono font-bold text-xs text-foreground hover:text-primary transition-colors cursor-pointer tracking-tight whitespace-nowrap"
            onClick={() => onView(sub)}
          >
            {sub.subscriptionCode || sub.id}
          </span>
          <span className="text-[10px] text-muted-foreground whitespace-nowrap">
            Created {formatDate(sub.createdAt)}
          </span>
        </div>
      );
    },
  },
  {
    accessorKey: "customerId",
    header: "Payer / Customer",
    cell: ({ row }) => {
      const sub = row.original;
      const payer = sub.payer || sub.customer;
      const memberCount = sub.members?.length || 1;
      return (
        <div className="flex items-center gap-2">
          <div className="h-7 w-7 rounded-full bg-primary/10 text-primary flex items-center justify-center shrink-0">
            <User className="h-3.5 w-3.5" />
          </div>
          <div className="flex flex-col min-w-0">
            {payer ? (
              <>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <Link
                    href={`/customers/${payer.id || (typeof sub.customerId === "string" ? sub.customerId : "")}`}
                    onClick={(e) => e.stopPropagation()}
                    className="font-semibold text-xs text-foreground hover:text-primary truncate underline-offset-2 hover:underline"
                  >
                    {payer.name}
                  </Link>
                  <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.2 rounded bg-muted text-muted-foreground">
                    Payer
                  </span>
                </div>
                <div className="flex items-center gap-2 text-[10px] text-muted-foreground truncate">
                  <span>{payer.phone}</span>
                  {memberCount > 1 && (
                    <span className="inline-flex items-center gap-0.5 text-primary font-medium">
                      <Users className="h-3 w-3" /> {memberCount} members
                    </span>
                  )}
                </div>
              </>
            ) : (
              <span className="text-xs text-muted-foreground truncate">
                ID: {typeof sub.customerId === "string" ? sub.customerId : (sub.customerId as { _id?: string; id?: string })?._id || (sub.customerId as { _id?: string; id?: string })?.id || "N/A"}
              </span>
            )}
          </div>
        </div>
      );
    },
  },
  {
    accessorKey: "price",
    header: "Price",
    cell: ({ row }) => (
      <span className="font-semibold text-xs text-foreground">
        {formatCurrency(row.original.price)}
      </span>
    ),
  },
  {
    id: "validity",
    header: "Validity",
    cell: ({ row }) => {
      const { startDate, endDate } = row.original;
      return (
        <div className="text-xs flex flex-col text-muted-foreground min-w-32 whitespace-nowrap">
          <span className="text-foreground font-medium whitespace-nowrap">{formatDate(startDate)}</span>
          <span className="text-[10px] text-muted-foreground whitespace-nowrap">to {formatDate(endDate)}</span>
        </div>
      );
    },
  },
  {
    id: "entitlements",
    header: "Entitlements",
    cell: ({ row }) => {
      const sub = row.original;
      const isMultiMember = sub.members && sub.members.length > 0;
      const memberCount = sub.members?.length || 1;

      // In accordance with backend contract:
      // Canonical member entitlements live under members[].entitlements.
      // Root entitlements is a compatibility projection of the primary member, NOT an aggregate.
      if (isMultiMember) {
        let totalRemaining = 0;
        let totalAllocated = 0;
        const serviceIdSet = new Set<string>();

        (sub.members || []).forEach((m) => {
          (m.entitlements || []).forEach((e) => {
            totalRemaining += e.remainingQuantity;
            totalAllocated += e.totalQuantity;
            if (e.serviceId) serviceIdSet.add(e.serviceId);
          });
        });

        return (
          <div className="flex flex-col text-xs min-w-30 whitespace-nowrap">
            <span className="font-semibold text-foreground whitespace-nowrap">
              {totalRemaining} / {totalAllocated} left
            </span>
            <span className="text-[10px] text-muted-foreground whitespace-nowrap">
              Across {memberCount} {memberCount === 1 ? "member" : "members"} ({serviceIdSet.size} svc)
            </span>
          </div>
        );
      }

      // Legacy single-customer projection
      const entitlements = sub.entitlements || [];
      const totalServices = entitlements.length;
      const totalRemaining = entitlements.reduce(
        (sum, e) => sum + e.remainingQuantity,
        0,
      );
      const totalAllocated = entitlements.reduce(
        (sum, e) => sum + e.totalQuantity,
        0,
      );

      return (
        <div className="flex flex-col text-xs min-w-30 whitespace-nowrap">
          <span className="font-semibold text-foreground whitespace-nowrap">
            {totalRemaining} / {totalAllocated} left
          </span>
          <span className="text-[10px] text-muted-foreground whitespace-nowrap">
            {totalServices} {totalServices === 1 ? "service" : "services"}{" "}
            included
          </span>
        </div>
      );
    },
  },
  {
    accessorKey: "permittedBranchIds",
    header: "Permitted Branches",
    cell: ({ row }) => {
      const branchIds = row.original.permittedBranchIds || [];
      if (branchIds.length === 0) {
        return (
          <span className="text-[11px] font-medium text-muted-foreground bg-muted/60 px-2.5 py-0.5 rounded-full inline-flex items-center gap-1 whitespace-nowrap shrink-0">
            <Building2 className="h-3 w-3" /> All Branches
          </span>
        );
      }
      return (
        <div className="flex items-center gap-1.5 flex-wrap min-w-44">
          {branchIds.map((bId) => (
            <span
              key={bId}
              className="text-[10px] font-medium bg-primary/10 text-primary border border-primary/20 px-2 py-0.5 rounded whitespace-nowrap shrink-0"
            >
              {getBranchName(bId)}
            </span>
          ))}
        </div>
      );
    },
  },
  {
    accessorKey: "status",
    header: "Status",
    cell: ({ row }) => (
      <div className="flex items-center gap-1.5 min-w-36 whitespace-nowrap">
        <SubscriptionStatusBadge status={row.original.status} />
        <SubscriptionPaymentBadge status={row.original.paymentStatus} />
      </div>
    ),
  },
  {
    id: "actions",
    header: () => <div className="text-right">Actions</div>,
    cell: ({ row }) => {
      const sub = row.original;
      const isActive = sub.status === "active" || sub.status === "pending_payment";

      return (
        <div
          className="flex items-center justify-end gap-1.5"
          onClick={(e) => e.stopPropagation()}
        >
          {canView && (
            <button
              type="button"
              onClick={() => onView(sub)}
              className="cursor-pointer h-8 w-8 rounded-lg hover:bg-muted hover:text-foreground flex items-center justify-center transition-colors text-muted-foreground"
              title="View Subscription"
            >
              <Eye className="h-4 w-4" />
            </button>
          )}

          {/* Authoritative Invoice Lifecycle Actions */}
          {(() => {
            const hasPopulatedInvoiceObj =
              sub.invoiceId && typeof sub.invoiceId === "object";
            const invoiceStatus = hasPopulatedInvoiceObj
              ? (sub.invoiceId as { status?: string }).status
              : undefined;
            const invoiceIdStr = hasPopulatedInvoiceObj
              ? (sub.invoiceId as { _id?: string; id?: string })._id ||
                (sub.invoiceId as { _id?: string; id?: string }).id
              : typeof sub.invoiceId === "string"
                ? sub.invoiceId
                : null;

            const isInvoiceCancelled =
              invoiceStatus === "cancelled" ||
              (!sub.invoiceId &&
                Array.isArray(sub.invoiceHistory) &&
                sub.invoiceHistory.length > 0 &&
                sub.invoiceHistory[sub.invoiceHistory.length - 1].status === "cancelled");

            const hasActiveOrPaidInvoice =
              Boolean(invoiceIdStr) && invoiceStatus !== "cancelled";

            if (hasActiveOrPaidInvoice) {
              return (
                <Link
                  href={`/billing/${invoiceIdStr}`}
                  className="cursor-pointer h-8 w-8 rounded-lg hover:bg-blue-500/10 hover:text-blue-600 flex items-center justify-center transition-colors text-blue-600 dark:text-blue-400"
                  title="View Invoice"
                >
                  <FileText className="h-4 w-4" />
                </Link>
              );
            }

            if (
              sub.status !== "cancelled" &&
              canGenerateInvoice &&
              onGenerateInvoice
            ) {
              if (isInvoiceCancelled) {
                return (
                  <button
                    type="button"
                    disabled={isGeneratingInvoice}
                    onClick={() => onGenerateInvoice(sub)}
                    className="cursor-pointer h-8 w-8 rounded-lg hover:bg-amber-500/10 hover:text-amber-600 flex items-center justify-center transition-colors text-amber-600 dark:text-amber-400 disabled:opacity-50 disabled:cursor-not-allowed"
                    title="Generate New Invoice (Replacement)"
                  >
                    <PlusCircle className="h-4 w-4" />
                  </button>
                );
              }

              if (!sub.invoiceId) {
                return (
                  <button
                    type="button"
                    disabled={isGeneratingInvoice}
                    onClick={() => onGenerateInvoice(sub)}
                    className="cursor-pointer h-8 w-8 rounded-lg hover:bg-emerald-500/10 hover:text-emerald-600 flex items-center justify-center transition-colors text-emerald-600 dark:text-emerald-400 disabled:opacity-50 disabled:cursor-not-allowed"
                    title="Generate Separate Invoice"
                  >
                    <Receipt className="h-4 w-4" />
                  </button>
                );
              }
            }

            return null;
          })()}

          {canRedeem && isActive && (
            <button
              type="button"
              onClick={() => onRedeem(sub)}
              className="cursor-pointer h-8 w-8 rounded-lg hover:bg-amber-500/10 hover:text-amber-600 flex items-center justify-center transition-colors text-amber-600 dark:text-amber-400"
              title="Manual Redemption"
            >
              <Gift className="h-4 w-4" />
            </button>
          )}

          {canRenew && onRenew && sub.status !== "cancelled" && (
            <button
              type="button"
              onClick={() => onRenew(sub)}
              className="cursor-pointer h-8 w-8 rounded-lg hover:bg-primary/10 hover:text-primary flex items-center justify-center transition-colors text-muted-foreground"
              title="Renew Subscription"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
          )}

          {canEdit && sub.status !== "cancelled" && (
            <button
              type="button"
              onClick={() => onEdit(sub)}
              className="cursor-pointer h-8 w-8 rounded-lg hover:bg-muted hover:text-foreground flex items-center justify-center transition-colors text-muted-foreground"
              title="Edit Subscription"
            >
              <Edit className="h-4 w-4" />
            </button>
          )}

          {canCancel && isActive && (
            <button
              type="button"
              onClick={() => onCancel(sub)}
              className="cursor-pointer h-8 w-8 rounded-lg hover:bg-destructive/10 hover:text-destructive flex items-center justify-center transition-colors text-destructive"
              title="Cancel Subscription"
            >
              <Ban className="h-4 w-4" />
            </button>
          )}
        </div>
      );
    },
  },
];
