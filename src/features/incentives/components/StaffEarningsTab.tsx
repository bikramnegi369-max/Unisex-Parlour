"use client";

import React, { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { SyncButton } from "@/components/ui/sync-button";
import { Skeleton } from "@/components/ui/skeleton";
import { Users, Search, ExternalLink, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import Link from "next/link";
import { incentivesApi } from "../api/incentives.api";
import {
  IncentiveLedgerEntry,
  IncentiveRecoveryObligation,
} from "../types/incentives.types";
import { useBranchContext } from "@/hooks/useBranchContext";
import {
  getIncentiveReferenceId,
  summarizeStaffIncentives,
} from "../utils/incentives.metrics";

interface StaffEarningsTabProps {
  staffList: Array<{
    _id: string;
    id?: string;
    name: string;
    staffCode?: string;
  }>;
}

interface PagedResult<T> {
  data: T[];
  meta: { totalPages: number };
}

const EMPTY_LEDGER_ENTRIES: IncentiveLedgerEntry[] = [];
const EMPTY_RECOVERY_OBLIGATIONS: IncentiveRecoveryObligation[] = [];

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

export const StaffEarningsTab: React.FC<StaffEarningsTabProps> = ({
  staffList = [],
}) => {
  const [search, setSearch] = useState("");
  const [selectedMonth, setSelectedMonth] = useState("");
  const { currentBranch, currentBranchId } = useBranchContext();
  const ledgerBranchId =
    currentBranchId && currentBranchId !== "all" ? currentBranchId : undefined;

  // Load each page because the table aggregates ledger values across all staff.
  const {
    data: ledgerData,
    isLoading,
    isFetching: isFetchingLedger,
    error,
    refetch,
  } = useQuery({
    queryKey: ["incentives", "all-ledger-metrics", currentBranchId],
    queryFn: () =>
      loadAllPages((page) =>
        incentivesApi.listLedgerEntries({
          branchId: ledgerBranchId,
          page,
          limit: 100,
        }),
      ),
  });

  const {
    data: recoveryData,
    isLoading: isLoadingRecovery,
    isFetching: isFetchingRecovery,
    error: recoveryError,
    refetch: refetchRecovery,
  } = useQuery({
    queryKey: ["incentives", "all-recovery-metrics", currentBranchId],
    queryFn: () =>
      loadAllPages((page) =>
        incentivesApi.listRecoveryObligations({ page, limit: 500 }),
      ),
  });

  const entries = ledgerData ?? EMPTY_LEDGER_ENTRIES;
  const obligations = recoveryData ?? EMPTY_RECOVERY_OBLIGATIONS;
  const isLoadingMetrics = isLoading || isLoadingRecovery;
  const isRefreshingMetrics = isFetchingLedger || isFetchingRecovery;
  const metricsError = error || recoveryError;

  const handleRefresh = async () => {
    const [ledgerRes, recoveryRes] = await Promise.allSettled([
      refetch(),
      refetchRecovery(),
    ]);
    const ledgerFailed =
      ledgerRes.status === "rejected" || ledgerRes.value.isError;
    const recoveryFailed =
      recoveryRes.status === "rejected" || recoveryRes.value.isError;
    if (ledgerFailed || recoveryFailed) {
      toast.error("Failed to refresh employee earnings. Please try again.");
    } else {
      toast.success("Employee earnings refreshed");
    }
  };

  const formatRupees = (paise: number) => {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 2,
      minimumFractionDigits: 2,
    }).format((paise || 0) / 100);
  };

  // Group once in O(N + M) and aggregate using shared domain rules
  const staffSummaries = useMemo(() => {
    const filteredEntries = selectedMonth
      ? entries.filter((entry: IncentiveLedgerEntry) => {
          const d = new Date(entry.createdAt);
          if (Number.isNaN(d.getTime())) return false;
          const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
          return ym === selectedMonth;
        })
      : entries;

    const entriesByStaff = new Map<string, IncentiveLedgerEntry[]>();
    for (const entry of filteredEntries) {
      const id = getIncentiveReferenceId(entry.staffId);
      if (!id) continue;
      const list = entriesByStaff.get(id);
      if (list) list.push(entry);
      else entriesByStaff.set(id, [entry]);
    }

    const obligationsByStaff = new Map<string, IncentiveRecoveryObligation[]>();
    for (const obligation of obligations) {
      const id = getIncentiveReferenceId(obligation.staffId);
      if (!id) continue;
      const list = obligationsByStaff.get(id);
      if (list) list.push(obligation);
      else obligationsByStaff.set(id, [obligation]);
    }

    return staffList.map((staff) => {
      const sId = String(staff._id || staff.id || "");
      const summary = summarizeStaffIncentives(
        entriesByStaff.get(sId) ?? EMPTY_LEDGER_ENTRIES,
        obligationsByStaff.get(sId) ?? EMPTY_RECOVERY_OBLIGATIONS,
      );

      return {
        ...staff,
        ...summary,
      };
    });
  }, [staffList, entries, obligations, selectedMonth]);

  // Filter staff by search; branch scope follows the application's branch selector.
  const filteredStaff = useMemo(() => {
    return staffSummaries.filter((staff) => {
      const matchesSearch =
        staff.name.toLowerCase().includes(search.toLowerCase()) ||
        (staff.staffCode &&
          staff.staffCode.toLowerCase().includes(search.toLowerCase()));
      return matchesSearch;
    });
  }, [staffSummaries, search]);

  return (
    <div className="space-y-6">
      {/* Search and Filter Controls */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-card p-4 rounded-2xl border border-border shadow-2xs">
        <div className="flex items-center gap-3 w-full sm:w-auto">
          <div className="relative w-full sm:w-72">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search team member by name or code..."
              className="pl-9 h-9 text-xs rounded-xl"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="flex items-center gap-2">
            <Input
              type="month"
              aria-label="Filter by month"
              className="h-9 text-xs rounded-xl w-40"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
            />
            {selectedMonth && (
              <button
                type="button"
                onClick={() => setSelectedMonth("")}
                className="text-xs text-muted-foreground hover:text-foreground underline whitespace-nowrap"
              >
                All time
              </button>
            )}
          </div>
        </div>

        <div className="flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-end">
          <div className="text-xs text-muted-foreground flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
            <span>
              {currentBranch?.name || "Selected organization scope"} ·
              Commission position is accrued less outstanding clawbacks; it is
              not proof of payroll payment.
            </span>
          </div>
          <SyncButton
            isSyncing={isRefreshingMetrics}
            onSync={handleRefresh}
            className="h-9 shrink-0"
          />
        </div>
      </div>

      {/* Staff Grid / Table */}
      {isLoadingMetrics || isRefreshingMetrics ? (
        <div className="border border-border rounded-2xl bg-card overflow-hidden shadow-2xs">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="bg-muted/50 border-b border-border text-muted-foreground font-semibold uppercase tracking-wider text-[11px]">
                  <th className="py-3.5 px-4">Team Member</th>
                  <th className="py-3.5 px-4 text-right">
                    Accrued & Confirmed
                  </th>
                  <th className="py-3.5 px-4 text-right">
                    Pending Service Completion
                  </th>
                  <th className="py-3.5 px-4 text-right">
                    Outstanding Clawback
                  </th>
                  <th className="py-3.5 px-4 text-right">
                    Net Commission Position
                  </th>
                  <th className="py-3.5 px-4 text-center">Profile Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i}>
                    <td className="py-3.5 px-4">
                      <Skeleton className="h-4 w-36 mb-1.5" />
                      <Skeleton className="h-3 w-24" />
                    </td>
                    <td className="py-3.5 px-4">
                      <Skeleton className="h-4 w-20 ml-auto" />
                    </td>
                    <td className="py-3.5 px-4">
                      <Skeleton className="h-4 w-16 ml-auto" />
                    </td>
                    <td className="py-3.5 px-4">
                      <Skeleton className="h-4 w-16 ml-auto" />
                    </td>
                    <td className="py-3.5 px-4">
                      <Skeleton className="h-4 w-20 ml-auto" />
                    </td>
                    <td className="py-3.5 px-4">
                      <Skeleton className="h-7 w-24 mx-auto rounded-lg" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : metricsError ? (
        <ErrorState
          title="Failed to load employee earnings"
          description="Could not aggregate incentive data for staff members."
          retryAction={{
            label: "Retry",
            onClick: () => {
              refetch();
              refetchRecovery();
            },
          }}
        />
      ) : filteredStaff.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No staff members found"
          description="No employee records matched your search."
        />
      ) : (
        <div className="border border-border rounded-2xl bg-card overflow-hidden shadow-2xs">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="bg-muted/50 border-b border-border text-muted-foreground font-semibold uppercase tracking-wider text-[11px]">
                  <th className="py-3.5 px-4">Team Member</th>
                  <th className="py-3.5 px-4 text-right">
                    Accrued & Confirmed
                  </th>
                  <th className="py-3.5 px-4 text-right">
                    Pending Service Completion
                  </th>
                  <th className="py-3.5 px-4 text-right">
                    Outstanding Clawback
                  </th>
                  <th className="py-3.5 px-4 text-right">
                    Net Commission Position
                  </th>
                  <th className="py-3.5 px-4 text-center">Profile Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredStaff.map((staff) => (
                  <tr
                    key={staff._id || staff.id}
                    className="hover:bg-muted/40 transition-colors"
                  >
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="font-bold text-foreground text-sm">
                        {staff.name}
                      </div>
                      <div className="text-[11px] font-mono text-muted-foreground">
                        {staff.staffCode || "No Code"} &bull;{" "}
                        {staff.totalTransactions} transactions
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-right font-medium text-foreground whitespace-nowrap">
                      {formatRupees(staff.confirmedEarningsPaise)}
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      {staff.pendingFulfillmentPaise > 0 ? (
                        <span className="font-medium text-amber-700 dark:text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded-md">
                          {formatRupees(staff.pendingFulfillmentPaise)}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      {staff.outstandingClawbackPaise > 0 ? (
                        <span className="font-medium text-red-700 dark:text-red-400 bg-red-500/10 px-2 py-0.5 rounded-md">
                          {formatRupees(staff.outstandingClawbackPaise)}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </td>
                    <td
                      className={`py-3.5 px-4 text-right font-bold whitespace-nowrap text-sm ${
                        staff.netCommissionPositionPaise < 0
                          ? "text-red-600 dark:text-red-400"
                          : "text-emerald-600 dark:text-emerald-400"
                      }`}
                    >
                      {formatRupees(staff.netCommissionPositionPaise)}
                    </td>
                    <td className="py-3.5 px-4 text-center whitespace-nowrap">
                      <Link
                        href={`/employees/${staff._id || staff.id}`}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border text-foreground hover:bg-accent hover:text-accent-foreground font-medium transition-colors text-xs"
                      >
                        <span>View Details</span>
                        <ExternalLink className="w-3 h-3" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
