"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  History,
  Plus,
  SlidersHorizontal,
  ExternalLink,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { useBranchContext } from "@/hooks/useBranchContext";
import { hasPermission } from "@/lib/permissions";
import { getErrorMessage } from "@/lib/api/errors";
import { formatInBranchTimezone } from "@/lib/formatters";
import {
  useAdjustLeaveBalance,
  useLeaveBalanceLedger,
  useLeaveBalances,
} from "@/features/leaves/hooks/useLeaveBalances";
import type {
  LeaveBalanceItemDTO,
  LeaveBalanceLedgerEntryDTO,
  LeaveLedgerEntryType,
} from "@/features/leaves/api/leaveBalances.api";

interface EmployeeLeavesTabProps {
  employeeId: string;
  employeeName: string;
}

const ENTRY_TYPE_META: Record<
  LeaveLedgerEntryType,
  {
    label: string;
    variant: "success" | "destructive" | "secondary" | "warning";
  }
> = {
  grant: { label: "Grant", variant: "secondary" },
  deduction: { label: "Deduction", variant: "destructive" },
  restoration: { label: "Restoration", variant: "success" },
  adjustment: { label: "Adjustment", variant: "warning" },
};

function generateIdempotencyKey() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `leave-adj:${crypto.randomUUID()}`;
  }
  return `leave-adj:${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function formatDays(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

export default function EmployeeLeavesTab({
  employeeId,
  employeeName,
}: EmployeeLeavesTabProps) {
  const { user } = useAuth();
  const { currentBranchId, currentBranch } = useBranchContext();
  const canManage = hasPermission(user, "employees.leaves.manage");

  const currentYear = new Date().getFullYear();
  const MIN_YEAR = 2000;
  const MAX_YEAR = 2100;
  const yearOptions = useMemo(
    () =>
      Array.from(
        { length: MAX_YEAR - MIN_YEAR + 1 },
        (_, i) => MAX_YEAR - i,
      ),
    [],
  );

  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const [policyFilter, setPolicyFilter] = useState<string>("");

  // Adjustment dialog state
  const [isAdjustOpen, setIsAdjustOpen] = useState(false);
  const [adjustPolicyId, setAdjustPolicyId] = useState<string>("");
  const [adjustDelta, setAdjustDelta] = useState<string>("1");
  const [adjustReason, setAdjustReason] = useState<string>("");
  const [adjustKey, setAdjustKey] = useState<string>("");

  const {
    data: balanceData,
    isLoading: isLoadingBalances,
    isError: isErrorBalances,
    error: balancesError,
    refetch: refetchBalances,
  } = useLeaveBalances(employeeId, selectedYear, currentBranchId);

  const {
    data: ledgerData,
    isLoading: isLoadingLedger,
    isError: isErrorLedger,
    refetch: refetchLedger,
  } = useLeaveBalanceLedger(
    employeeId,
    {
      year: selectedYear,
      leavePolicyId: policyFilter || null,
      limit: 50,
    },
    currentBranchId,
  );

  const adjustMutation = useAdjustLeaveBalance();

  const balances = useMemo<LeaveBalanceItemDTO[]>(
    () => balanceData?.balances ?? [],
    [balanceData?.balances],
  );
  const entries = useMemo(
    () => ledgerData?.entries ?? [],
    [ledgerData?.entries],
  );

  const openAdjustDialog = (policyId?: string) => {
    const defaultPolicyId =
      policyId ||
      balances.find((b: LeaveBalanceItemDTO) => b.isPolicyActive)
        ?.leavePolicyId ||
      "";
    setAdjustPolicyId(defaultPolicyId);
    setAdjustDelta("1");
    setAdjustReason("");
    setAdjustKey(generateIdempotencyKey());
    setIsAdjustOpen(true);
  };

  const handleAdjustSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedDelta = Number(adjustDelta);
    if (!adjustPolicyId) {
      toast.error("Please select a leave policy.");
      return;
    }
    if (!Number.isFinite(parsedDelta) || parsedDelta === 0) {
      toast.error("Adjustment days must be a non-zero number.");
      return;
    }
    if (adjustReason.trim().length < 3) {
      toast.error("Please provide a reason (at least 3 characters).");
      return;
    }

    try {
      const result = await adjustMutation.mutateAsync({
        staffId: employeeId,
        leavePolicyId: adjustPolicyId,
        periodYear: selectedYear,
        deltaDays: parsedDelta,
        reason: adjustReason.trim(),
        idempotencyKey: adjustKey || generateIdempotencyKey(),
      });
      toast.success(
        result.duplicate
          ? "Adjustment already applied."
          : `Updated ${result.balance.policyCode} balance to ${formatDays(result.balance.availableBalance)} day(s).`,
      );
      setIsAdjustOpen(false);
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to adjust leave balance."));
    }
  };

  return (
    <div className="space-y-6">
      {/* Balances Summary Section */}
      <div className="bg-card border border-border/80 rounded-2xl p-6 shadow-sm space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/80 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-primary/10 text-primary">
              <CalendarDays size={18} />
            </div>
            <div>
              <h3 className="text-base font-semibold text-foreground">
                Leave Balances
              </h3>
              <p className="text-xs text-muted-foreground">
                Available entitlement, usage, and adjustments for {employeeName}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center rounded-lg border border-input bg-background">
              <button
                type="button"
                aria-label="Previous year"
                disabled={selectedYear <= MIN_YEAR}
                onClick={() => setSelectedYear((y) => Math.max(MIN_YEAR, y - 1))}
                className="inline-flex h-8 w-7 items-center justify-center text-muted-foreground hover:text-foreground disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <select
                aria-label="Leave balance year"
                value={String(selectedYear)}
                onChange={(e) => setSelectedYear(Number(e.target.value))}
                className="h-8 bg-background px-1.5 text-xs font-medium text-foreground focus:outline-none"
              >
                {yearOptions.map((yr) => (
                  <option
                    key={yr}
                    value={String(yr)}
                    className="bg-background text-foreground"
                  >
                    {yr}
                  </option>
                ))}
              </select>
              <button
                type="button"
                aria-label="Next year"
                disabled={selectedYear >= MAX_YEAR}
                onClick={() => setSelectedYear((y) => Math.min(MAX_YEAR, y + 1))}
                className="inline-flex h-8 w-7 items-center justify-center text-muted-foreground hover:text-foreground disabled:opacity-40"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <Link
              href={`/leaves?staffId=${encodeURIComponent(employeeId)}`}
              className="inline-flex h-8 items-center justify-center rounded-lg border border-input bg-background px-3 text-xs font-medium text-foreground shadow-xs hover:bg-muted"
            >
              <ExternalLink className="mr-1.5 h-3.5 w-3.5" />
              Leave Requests
            </Link>

            {canManage && balances.length > 0 && (
              <Button size="sm" onClick={() => openAdjustDialog()}>
                <SlidersHorizontal className="mr-1.5 h-3.5 w-3.5" />
                Adjust Balance
              </Button>
            )}
          </div>
        </div>

        {isLoadingBalances ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <Skeleton className="h-32 w-full rounded-xl" />
            <Skeleton className="h-32 w-full rounded-xl" />
            <Skeleton className="h-32 w-full rounded-xl" />
          </div>
        ) : isErrorBalances ? (
          <ErrorState
            title="Could not load leave balances"
            description={getErrorMessage(
              balancesError,
              "Unable to fetch leave balances for this employee.",
            )}
            retryAction={{ label: "Retry", onClick: () => refetchBalances() }}
          />
        ) : balances.length === 0 ? (
          <EmptyState
            icon={CalendarDays}
            title="No active leave policies"
            description="Configure leave policies in Settings → Leave Policies to track staff entitlements and balances."
          />
        ) : (
          <>
            {balanceData?.totals && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="rounded-xl border border-border/70 bg-muted/20 p-3.5">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                    Paid Leave Left
                  </p>
                  <p className="mt-1 text-2xl font-bold text-foreground">
                    {formatDays(balanceData.totals.paidAvailable)}{" "}
                    <span className="text-xs font-normal text-muted-foreground">
                      days
                    </span>
                  </p>
                </div>
                <div className="rounded-xl border border-border/70 bg-muted/20 p-3.5">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                    Paid Leave Taken
                  </p>
                  <p className="mt-1 text-2xl font-bold text-foreground">
                    {formatDays(balanceData.totals.paidTaken)}{" "}
                    <span className="text-xs font-normal text-muted-foreground">
                      days
                    </span>
                  </p>
                </div>
                <div className="rounded-xl border border-border/70 bg-muted/20 p-3.5">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                    Total Allocated
                  </p>
                  <p className="mt-1 text-2xl font-bold text-foreground">
                    {formatDays(balanceData.totals.paidAllocated)}{" "}
                    <span className="text-xs font-normal text-muted-foreground">
                      days
                    </span>
                  </p>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
              {balances.map((item: LeaveBalanceItemDTO) => {
                const denom = Math.max(0, item.totalAllocated);
                const usedPct =
                  denom > 0
                    ? Math.min(100, Math.round((item.takenDays / denom) * 100))
                    : 0;
                return (
                  <Card
                    key={item.leavePolicyId}
                    className="p-4 flex flex-col justify-between gap-3 border-border/80"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-semibold text-sm text-foreground">
                            {item.policyName}
                          </p>
                          <p className="text-[11px] text-muted-foreground font-mono">
                            {item.policyCode}
                          </p>
                        </div>
                        <div className="flex flex-wrap justify-end gap-1">
                          <Badge
                            variant={item.isPaid ? "success" : "outline"}
                          >
                            {item.isPaid ? "Paid" : "Unpaid"}
                          </Badge>
                          {item.isProjected && (
                            <Badge variant="secondary">Projected</Badge>
                          )}
                          {!item.isPolicyActive && (
                            <Badge variant="outline">Inactive</Badge>
                          )}
                        </div>
                      </div>

                      <div className="flex items-baseline justify-between pt-1">
                        <div>
                          <span
                            className={`text-2xl font-bold ${
                              item.availableBalance < 0
                                ? "text-destructive"
                                : "text-foreground"
                            }`}
                          >
                            {formatDays(item.availableBalance)}
                          </span>
                          <span className="ml-1 text-xs text-muted-foreground">
                            left
                          </span>
                        </div>
                        <span className="text-xs text-muted-foreground">
                          {formatDays(item.takenDays)} taken
                        </span>
                      </div>

                      {item.isPaid && (
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                          <div
                            className={`h-full rounded-full transition-all ${
                              usedPct >= 90 ? "bg-destructive" : "bg-primary"
                            }`}
                            style={{ width: `${usedPct}%` }}
                          />
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-border/60 text-[11px]">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-muted-foreground">
                        <span title="Opening balance at the start of the year">
                          Opening: <strong className="text-foreground font-semibold tabular-nums">{formatDays(item.openingBalance)}</strong>
                        </span>
                        <span title="Accrued / granted credits during the year">
                          Credits: <strong className="text-emerald-600 dark:text-emerald-400 font-semibold tabular-nums">+{formatDays(item.credits)}</strong>
                        </span>
                        <span title="Manual adjustments applied">
                          Adjusted: <strong className="text-foreground font-semibold tabular-nums">{item.adjustments >= 0 ? `+${formatDays(item.adjustments)}` : formatDays(item.adjustments)}</strong>
                        </span>
                      </div>
                      {canManage && item.isPolicyActive && (
                        <button
                          type="button"
                          onClick={() => openAdjustDialog(item.leavePolicyId)}
                          className="font-semibold text-primary hover:underline inline-flex items-center gap-1 cursor-pointer shrink-0"
                        >
                          <Plus className="h-3 w-3" />
                          Adjust
                        </button>
                      )}
                    </div>
                  </Card>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Immutable Ledger Section */}
      <div className="bg-card border border-border/80 rounded-2xl p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/80 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-muted text-foreground">
              <History size={18} />
            </div>
            <div>
              <h3 className="text-base font-semibold text-foreground">
                Leave Balance Ledger
              </h3>
              <p className="text-xs text-muted-foreground">
                Immutable audit trail of grants, deductions, restorations, and manual adjustments ({selectedYear})
              </p>
            </div>
          </div>

          <select
            aria-label="Filter ledger by policy"
            value={policyFilter}
            onChange={(e) => setPolicyFilter(e.target.value)}
            className="h-8 rounded-lg border border-input bg-background px-2.5 text-xs text-foreground"
          >
            <option value="">All Policies</option>
            {balances.map((b: LeaveBalanceItemDTO) => (
              <option key={b.leavePolicyId} value={b.leavePolicyId}>
                {b.policyCode} — {b.policyName}
              </option>
            ))}
          </select>
        </div>

        {isLoadingLedger ? (
          <Skeleton className="h-40 w-full rounded-xl" />
        ) : isErrorLedger ? (
          <ErrorState
            title="Could not load leave ledger"
            description="Please try again."
            retryAction={{ label: "Retry", onClick: () => refetchLedger() }}
          />
        ) : entries.length === 0 ? (
          <EmptyState
            icon={History}
            title="No ledger entries yet"
            description="Ledger entries are recorded automatically when a leave is approved, cancelled, or manually adjusted."
          />
        ) : (
          <div className="overflow-x-auto rounded-xl border border-border/70">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Policy</TableHead>
                  <TableHead className="text-right">Delta</TableHead>
                  <TableHead className="text-right">Balance After</TableHead>
                  <TableHead>Reference</TableHead>
                  <TableHead>Reason</TableHead>
                  <TableHead>Actor</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {entries.map((entry: LeaveBalanceLedgerEntryDTO) => {
                  const meta = ENTRY_TYPE_META[entry.entryType] || {
                    label: entry.entryType,
                    variant: "secondary" as const,
                  };
                  return (
                    <TableRow key={entry.id}>
                      <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                        {formatInBranchTimezone(
                          entry.createdAt,
                          currentBranch?.timezone || "Asia/Kolkata",
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge variant={meta.variant}>{meta.label}</Badge>
                      </TableCell>
                      <TableCell className="text-xs font-medium">
                        {entry.policyCode || "—"}
                      </TableCell>
                      <TableCell
                        className={`text-right text-xs font-semibold ${
                          entry.deltaDays >= 0
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-destructive"
                        }`}
                      >
                        {entry.deltaDays > 0
                          ? `+${formatDays(entry.deltaDays)}`
                          : formatDays(entry.deltaDays)}
                      </TableCell>
                      <TableCell className="text-right text-xs font-medium">
                        {formatDays(entry.balanceAfter)}
                      </TableCell>
                      <TableCell className="text-xs">
                        {entry.leaveId ? (
                          <Link
                            href={`/leaves/${entry.leaveId}`}
                            className="text-primary hover:underline font-mono"
                          >
                            {entry.leaveCode || entry.leaveId.slice(-6)}
                          </Link>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground max-w-60 truncate">
                        {entry.reason || "—"}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                        {entry.actorName || "System"}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </div>

      {/* Manual Adjustment Dialog */}
      <Dialog
        isOpen={isAdjustOpen}
        onClose={() => setIsAdjustOpen(false)}
        title={`Adjust Leave Balance (${selectedYear})`}
      >
        <form onSubmit={handleAdjustSubmit} className="space-y-4 pt-2">
          <div className="space-y-1.5">
            <label htmlFor="adj-policy" className="text-xs font-medium">
              Leave Policy <span className="text-destructive">*</span>
            </label>
            <select
              id="adj-policy"
              value={adjustPolicyId}
              onChange={(e) => setAdjustPolicyId(e.target.value)}
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
            >
              {balances
                .filter((b: LeaveBalanceItemDTO) => b.isPolicyActive)
                .map((b: LeaveBalanceItemDTO) => (
                  <option key={b.leavePolicyId} value={b.leavePolicyId}>
                    {b.policyCode} — {b.policyName} (Left:{" "}
                    {formatDays(b.availableBalance)})
                  </option>
                ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="adj-delta" className="text-xs font-medium">
              Adjustment Days <span className="text-destructive">*</span>
            </label>
            <Input
              id="adj-delta"
              type="number"
              step="0.5"
              value={adjustDelta}
              onChange={(e) => setAdjustDelta(e.target.value)}
              placeholder="Use positive to credit (+2) or negative to deduct (-1)"
            />
            <p className="text-[11px] text-muted-foreground">
              Positive values add days (e.g. <code>2</code> for carry-forward);
              negative values deduct days (e.g. <code>-1</code> for correction).
            </p>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="adj-reason" className="text-xs font-medium">
              Reason <span className="text-destructive">*</span>
            </label>
            <Textarea
              id="adj-reason"
              value={adjustReason}
              onChange={(e) => setAdjustReason(e.target.value)}
              placeholder="Explain why this balance is being adjusted..."
              className="h-20 resize-none text-xs"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-border">
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsAdjustOpen(false)}
              disabled={adjustMutation.isPending}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={adjustMutation.isPending}>
              {adjustMutation.isPending ? "Applying..." : "Apply Adjustment"}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
