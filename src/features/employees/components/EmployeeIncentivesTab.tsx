"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Pagination } from "@/components/ui/pagination";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { toast } from "sonner";
import {
  TrendingUp,
  Award,
  Clock,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  ShieldCheck,
  ChevronDown,
  ChevronUp,
  Receipt,
  ExternalLink,
  Copy,
  Check,
} from "lucide-react";
import { incentivesApi } from "@/features/incentives/api/incentives.api";
import { IncentiveLedgerEntry, IncentiveRecoveryObligation } from "@/features/incentives/types/incentives.types";
import { FulfillmentBadge } from "@/features/incentives/components/FulfillmentBadge";
import { summarizeStaffIncentives } from "@/features/incentives/utils/incentives.metrics";
import { useBranchContext } from "@/hooks/useBranchContext";
import { formatPaiseCurrency } from "@/lib/formatters";

interface EmployeeIncentivesTabProps {
  employeeId: string;
  employeeName: string;
  staffCode: string;
}

interface PagedResult<T> {
  data: T[];
  meta: { totalPages: number };
}

const loadAllPages = async <T,>(
  loadPage: (page: number) => Promise<PagedResult<T>>,
): Promise<T[]> => {
  const firstPage = await loadPage(1);
  const remainingPages = await Promise.all(
    Array.from(
      { length: Math.max(0, firstPage.meta.totalPages - 1) },
      (_, index) => loadPage(index + 2),
    ),
  );
  return [...firstPage.data, ...remainingPages.flatMap((page) => page.data)];
};

interface ResolvedInvoiceInfo {
  targetId: string;
  displayNumber: string;
  isPopulated: boolean;
  status?: string;
}

const resolveInvoiceInfo = (
  invoiceId?: IncentiveLedgerEntry["invoiceId"],
): ResolvedInvoiceInfo | null => {
  if (!invoiceId) return null;
  if (typeof invoiceId === "object" && invoiceId !== null) {
    const targetId = invoiceId._id;
    const displayNumber = invoiceId.invoiceNumber || targetId;
    return {
      targetId,
      displayNumber,
      isPopulated: true,
      status: invoiceId.status,
    };
  }
  const idStr = String(invoiceId).trim();
  if (!idStr) return null;
  return {
    targetId: idStr,
    displayNumber: idStr.length === 24 ? `Invoice #${idStr.slice(-8).toUpperCase()}` : idStr,
    isPopulated: false,
    status: undefined,
  };
};

export function EmployeeIncentivesTab({
  employeeId,
  employeeName,
  staffCode,
}: EmployeeIncentivesTabProps) {
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [expandedExplanation, setExpandedExplanation] = useState<string | null>(null);
  const [copiedInvoiceId, setCopiedInvoiceId] = useState<string | null>(null);

  const copyInvoiceNumber = async (text: string, entryId: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedInvoiceId(entryId);
      toast.success(`Copied to clipboard: ${text}`);
      setTimeout(() => setCopiedInvoiceId(null), 2000);
    } catch {
      toast.error("Failed to copy invoice identifier");
    }
  };

  const { currentBranchId } = useBranchContext();
  const branchId =
    currentBranchId && currentBranchId !== "all" ? currentBranchId : undefined;

  // 1. Fetch Employee's Earnings History (Immutable Ledger)
  const {
    data: ledgerData,
    isLoading: isLedgerLoading,
    error: ledgerError,
    refetch: refetchLedger,
  } = useQuery({
    queryKey: ["incentives", "employee-ledger", currentBranchId, employeeId, page, limit],
    queryFn: () =>
      incentivesApi.listLedgerEntries({
        staffId: employeeId,
        branchId,
        page,
        limit,
      }),
  });

  // 2. Load all ledger pages for accurate employee-wide summary cards.
  const {
    data: allLedgerEntries,
    isLoading: isLedgerSummaryLoading,
    error: ledgerSummaryError,
    refetch: refetchLedgerSummary,
  } = useQuery({
    queryKey: ["incentives", "employee-ledger-summary", currentBranchId, employeeId],
    queryFn: () =>
      loadAllPages((summaryPage) =>
        incentivesApi.listLedgerEntries({
          staffId: employeeId,
          branchId,
          page: summaryPage,
          limit: 500,
        }),
      ),
  });

  // 3. Load all recovery obligations so the balance is not limited to the first page.
  const {
    data: recoveryData,
    isLoading: isRecoveryLoading,
    error: recoveryError,
    refetch: refetchRecovery,
  } = useQuery({
    queryKey: ["incentives", "employee-recovery", currentBranchId, employeeId],
    queryFn: () =>
      loadAllPages((recoveryPage) =>
        incentivesApi.listRecoveryObligations({
          staffId: employeeId,
          page: recoveryPage,
          limit: 500,
        }),
      ),
  });

  // Format integer paise using shared regional currency formatter
  const formatRupees = (paise: number) =>
    formatPaiseCurrency(paise, {
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    });

  const ledgerEntries: IncentiveLedgerEntry[] = ledgerData?.data || [];
  const meta = ledgerData?.meta || { page: 1, limit: 10, total: 0, totalPages: 1 };
  const summaryLedgerEntries: IncentiveLedgerEntry[] = allLedgerEntries || [];
  const obligations: IncentiveRecoveryObligation[] = recoveryData || [];

  // Derived calculations for summary cards using shared domain rules
  const {
    confirmedEarningsPaise: totalEarnedPaise,
    pendingFulfillmentPaise: pendingConfirmationPaise,
    outstandingClawbackPaise: outstandingRecoveryPaise,
    netCommissionPositionPaise,
  } = summarizeStaffIncentives(summaryLedgerEntries, obligations);

  const netCommissionPaise = Math.max(0, netCommissionPositionPaise);
  const summaryError = ledgerSummaryError || recoveryError;
  const retrySummary = () => {
    void refetchLedgerSummary();
    void refetchRecovery();
  };

  const toggleExplanation = (id: string) => {
    setExpandedExplanation(expandedExplanation === id ? null : id);
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Educational Header Banner */}
      <div className="bg-linear-to-r from-blue-500/10 via-indigo-500/5 to-card border border-blue-500/25 rounded-2xl p-5 shadow-2xs">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-blue-600 text-white shadow-xs">
              <Award className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-foreground">
                Incentives & Performance Earnings for {employeeName}
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Staff Code: <span className="font-mono font-medium text-foreground">{staffCode}</span> &bull;
                Earnings are calculated on net service and product value upon payment settlement and verified service completion.
              </p>
            </div>
          </div>
          <Badge variant="outline" className="bg-card/80 border-blue-500/25 text-blue-700 dark:text-blue-400 font-semibold px-3 py-1">
            Authoritative Records
          </Badge>
        </div>
      </div>

      {summaryError && (
        <ErrorState
          title="Unable to load incentive totals"
          description="Employee-wide earnings and recovery totals could not be calculated."
          retryAction={{ label: "Retry", onClick: retrySummary }}
        />
      )}

      {/* User-Friendly Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* Net Take-Home Incentives */}
        <Card className="rounded-2xl border-border shadow-2xs bg-card">
          <CardHeader className="py-3 px-4 flex flex-row items-center justify-between pb-1">
            <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Net Commission
            </CardTitle>
            <TrendingUp className="w-4 h-4 text-emerald-600" />
          </CardHeader>
          <CardContent className="px-4 pb-3">
            <div className="text-2xl font-bold text-emerald-700">
              {isLedgerSummaryLoading || isRecoveryLoading || summaryError
                ? "—"
                : formatRupees(netCommissionPaise)}
            </div>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              Approved earnings minus adjustments
            </p>
          </CardContent>
        </Card>

        {/* Confirmed / Earned Amount */}
        <Card className="rounded-2xl border-border shadow-2xs bg-card">
          <CardHeader className="py-3 px-4 flex flex-row items-center justify-between pb-1">
            <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Completed Earnings
            </CardTitle>
            <CheckCircle2 className="w-4 h-4 text-blue-600" />
          </CardHeader>
          <CardContent className="px-4 pb-3">
            <div className="text-2xl font-bold text-foreground">
              {isLedgerSummaryLoading || ledgerSummaryError
                ? "—"
                : formatRupees(totalEarnedPaise)}
            </div>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              Service completed & payment settled
            </p>
          </CardContent>
        </Card>

        {/* Pending Service Completion */}
        <Card className="rounded-2xl border-border shadow-2xs bg-card">
          <CardHeader className="py-3 px-4 flex flex-row items-center justify-between pb-1">
            <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Pending Confirmation
            </CardTitle>
            <Clock className="w-4 h-4 text-amber-500" />
          </CardHeader>
          <CardContent className="px-4 pb-3">
            <div className="text-2xl font-bold text-amber-600">
              {isLedgerSummaryLoading || ledgerSummaryError
                ? "—"
                : formatRupees(pendingConfirmationPaise)}
            </div>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              Paid invoice awaiting service sign-off
            </p>
          </CardContent>
        </Card>

        {/* Amount to Recover from Returns */}
        <Card className="rounded-2xl border-border shadow-2xs bg-card">
          <CardHeader className="py-3 px-4 flex flex-row items-center justify-between pb-1">
            <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Amount to Recover
            </CardTitle>
            <AlertCircle className="w-4 h-4 text-red-500" />
          </CardHeader>
          <CardContent className="px-4 pb-3">
            <div className="text-2xl font-bold text-red-600">
              {isRecoveryLoading || recoveryError
                ? "—"
                : formatRupees(outstandingRecoveryPaise)}
            </div>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              Refund or return commission adjustments
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Transaction-Level Earnings History Table */}
      <div className="bg-card border border-border rounded-2xl overflow-hidden shadow-2xs space-y-0">
        <div className="p-4 border-b border-border flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
          <div>
            <h4 className="text-sm font-bold text-foreground">Earnings History</h4>
            <p className="text-xs text-muted-foreground">
              Transaction-by-transaction log of all commissions, service completions, and adjustments.
            </p>
          </div>
          <span className="text-xs text-muted-foreground font-mono">
            {meta.total} total records
          </span>
        </div>

        {isLedgerLoading ? (
          <div className="p-12 text-center text-xs text-muted-foreground">
            <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-2" />
            Loading earnings history...
          </div>
        ) : ledgerError ? (
          <div className="p-8">
            <ErrorState
              title="Unable to load earnings history"
              description="Failed to fetch transaction entries for this employee."
              retryAction={{
                label: "Retry",
                onClick: () => refetchLedger(),
              }}
            />
          </div>
        ) : ledgerEntries.length === 0 ? (
          <div className="p-8">
            <EmptyState
              icon={Award}
              title="No earnings recorded yet"
              description="Completed services and settled invoices will appear here automatically."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-muted/50 border-b border-border text-muted-foreground font-semibold uppercase tracking-wider text-[11px]">
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Activity Type</th>
                  <th className="py-3 px-4">Plan Applied</th>
                  <th className="py-3 px-4">Service Status</th>
                  <th className="py-3 px-4 text-right">Commission Amount</th>
                  <th className="py-3 px-4 text-center">Explanation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {ledgerEntries.map((entry) => {
                  const isClawback = entry.entryType === "CLAWBACK";
                  const entryId = entry.id || entry._id || "";
                  const isExpanded = expandedExplanation === entryId;
                  const schemeObj =
                    typeof entry.schemeId === "object" ? entry.schemeId : null;
                  const invoiceInfo = resolveInvoiceInfo(entry.invoiceId);

                  return (
                    <React.Fragment key={entryId}>
                      <tr className="hover:bg-muted/40 transition-colors">
                        <td className="py-3 px-4 text-muted-foreground whitespace-nowrap">
                          {new Date(entry.createdAt).toLocaleDateString("en-IN", {
                            day: "2-digit",
                            month: "short",
                            year: "numeric",
                          })}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          {isClawback ? (
                            <Badge variant="outline" className="bg-red-50 text-red-700 border-red-200 font-medium">
                              Adjustment / Return
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200 font-medium">
                              Earned Commission
                            </Badge>
                          )}
                        </td>
                        <td className="py-3 px-4 font-medium text-foreground whitespace-nowrap">
                          {schemeObj?.name || "Standard Commission"}
                          {schemeObj?.code && (
                            <div className="text-[10px] font-mono text-muted-foreground">{schemeObj.code}</div>
                          )}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <FulfillmentBadge status={entry.fulfillmentStatus} />
                        </td>
                        <td className={`py-3 px-4 text-right font-bold whitespace-nowrap ${
                          isClawback ? "text-red-600" : "text-emerald-700"
                        }`}>
                          {isClawback ? "-" : "+"}{formatRupees(entry.amountInPaise)}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => toggleExplanation(entryId)}
                            className="h-7 text-xs gap-1 text-muted-foreground hover:text-foreground"
                          >
                            <HelpCircle className="w-3.5 h-3.5" />
                            <span>Why?</span>
                            {isExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                          </Button>
                        </td>
                      </tr>

                      {/* Expandable "How was this calculated?" Drawer */}
                      {isExpanded && (
                        <tr className="bg-blue-50/30 border-b border-blue-100/60">
                          <td colSpan={6} className="p-4">
                            <div className="bg-card rounded-xl border border-blue-500/25 p-4 space-y-2 text-xs">
                              <div className="font-bold text-foreground flex items-center gap-1.5">
                                <ShieldCheck className="w-4 h-4 text-blue-600" />
                                Calculation Details & Evidence
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1 text-muted-foreground">
                                <div>
                                  <span className="font-medium text-foreground">Net Sale Value: </span>
                                  {formatRupees(entry.attributedRevenueInPaise || entry.sourceRevenueInPaise || 0)}
                                </div>
                                <div>
                                  <span className="font-medium text-foreground">Commission Rate: </span>
                                  {entry.calculationSnapshot?.appliedRate ? `${entry.calculationSnapshot.appliedRate}%` : "Fixed Tier"}
                                </div>
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="font-medium text-foreground">Invoice: </span>
                                  {invoiceInfo ? (
                                    <div className="inline-flex items-center gap-1.5 flex-wrap">
                                      <Link
                                        href={`/billing/${invoiceInfo.targetId}`}
                                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 hover:text-blue-900 border border-blue-200/90 font-mono text-xs font-semibold transition-all group cursor-pointer shadow-2xs"
                                        title={`Navigate to invoice ${invoiceInfo.displayNumber}`}
                                      >
                                        <Receipt className="w-3.5 h-3.5 text-blue-600 group-hover:scale-110 transition-transform" />
                                        <span className="underline-offset-2 group-hover:underline">{invoiceInfo.displayNumber}</span>
                                        <ExternalLink className="w-3 h-3 text-blue-500 opacity-70 group-hover:opacity-100 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all" />
                                      </Link>
                                      {invoiceInfo.status && (
                                        <Badge variant="outline" className="text-[10px] uppercase font-mono px-1.5 py-0 bg-white text-muted-foreground border-border">
                                          {invoiceInfo.status}
                                        </Badge>
                                      )}
                                      <button
                                        type="button"
                                        onClick={() => copyInvoiceNumber(invoiceInfo.displayNumber, entryId)}
                                        className="p-1 rounded text-muted-foreground hover:text-foreground hover:bg-accent transition-colors cursor-pointer"
                                        title="Copy Invoice Reference"
                                      >
                                        {copiedInvoiceId === entryId ? (
                                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                                        ) : (
                                          <Copy className="w-3.5 h-3.5" />
                                        )}
                                      </button>
                                    </div>
                                  ) : (
                                    <span className="font-mono text-muted-foreground italic text-[11px]">
                                      Not applicable (Direct / Attendance bonus)
                                    </span>
                                  )}
                                </div>
                              </div>
                              <div className="text-[11px] text-muted-foreground pt-1 border-t border-border">
                                {entry.fulfillmentStatus === "confirmed" ? (
                                  <span className="text-emerald-700 font-medium">
                                    &bull; Fully unlocked for payroll because both invoice payment and physical service execution were confirmed.
                                  </span>
                                ) : entry.fulfillmentStatus === "not_applicable" ? (
                                  <span className="text-emerald-700 font-medium">
                                    &bull; Unlocked for payroll immediately upon payment settlement and issuance/finalization (no service completion gate applies).
                                  </span>
                                ) : entry.fulfillmentStatus === "cancelled" ? (
                                  <span className="text-muted-foreground font-medium">
                                    &bull; This entry was cancelled or reversed and is excluded from payable earnings.
                                  </span>
                                ) : entry.fulfillmentStatus === "corrected" ? (
                                  <span className="text-blue-700 font-medium">
                                    &bull; Superseded by a subsequent attribution or fulfillment correction entry.
                                  </span>
                                ) : (
                                  <span className="text-amber-700 font-medium">
                                    &bull; Pending payroll unlock: The customer has paid, but verified service completion is awaiting sign-off.
                                  </span>
                                )}
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {meta.total > 0 && (
          <div className="p-3 border-t border-border bg-muted/40">
            <Pagination
              currentPage={page}
              totalPages={meta.totalPages}
              totalItems={meta.total}
              itemLabel="earnings records"
              pageSize={limit}
              onPageSizeChange={(newLimit) => {
                setLimit(newLimit);
                setPage(1);
              }}
              onPageChange={setPage}
            />
          </div>
        )}
      </div>
    </div>
  );
}
