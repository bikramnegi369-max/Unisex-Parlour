"use client";

import React from "react";
import { PayrollRecord } from "../api/payroll.api";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  FileText,
  Loader2,
} from "lucide-react";

interface CalculationBreakdownDialogProps {
  record: PayrollRecord | null;
  isOpen: boolean;
  onClose: () => void;
  onDownloadPdf?: () => void | Promise<void> | null;
}

export function CalculationBreakdownDialog({
  record,
  isOpen,
  onClose,
  onDownloadPdf,
}: CalculationBreakdownDialogProps) {
  const [isDownloadingPdf, setIsDownloadingPdf] = React.useState(false);
  const [showCommissionBreakdown, setShowCommissionBreakdown] = React.useState(false);

  if (!record) return null;

  const handleDownloadClick = async () => {
    if (!onDownloadPdf || isDownloadingPdf) return;
    setIsDownloadingPdf(true);
    try {
      await onDownloadPdf();
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  const staff = typeof record.staffId === "object" ? record.staffId : null;
  const branch = typeof record.branchId === "object" ? record.branchId : null;
  const att = record.attendanceSummarySnapshot;
  const calc = record.calculations;
  const structure = record.salaryStructureSnapshot;
  const attendanceIncentiveInPaise = Math.max(
    0,
    (record.incentiveAmountInPaise || 0) - (record.incentiveLedgerAmountInPaise || 0),
  );
  const formatPaise = (paise: number) =>
    `₹${(paise / 100).toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;

  return (
    <Dialog
      isOpen={isOpen}
      onClose={onClose}
      title="Salary Calculation Transparency & Audit Breakdown"
      maxWidth="3xl"
    >
      <div className="space-y-5 pt-2">
        {/* Top Header Card */}
        <div className="p-4 rounded-xl bg-muted/40 border flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-full bg-primary/10 text-primary font-bold flex items-center justify-center uppercase border shrink-0">
              {staff?.name.slice(0, 2) || "EM"}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-bold text-foreground text-sm truncate">{staff?.name}</span>
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide ${
                    record.status === "paid"
                      ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                      : "bg-secondary text-secondary-foreground"
                  }`}
                >
                  {record.status}
                </span>
              </div>
              <div className="text-xs text-muted-foreground truncate">
                {staff?.designation} • Code: <span className="font-mono">{staff?.staffCode}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-3 w-full sm:w-auto pt-2 sm:pt-0 border-t sm:border-t-0">
            <div className="sm:text-right">
              <div className="text-[11px] text-muted-foreground uppercase font-semibold tracking-wider">Net Pay</div>
              <div className="text-xl font-bold font-mono tabular-nums text-foreground">
                ₹{calc.netPayable.toLocaleString()}
              </div>
            </div>
            {onDownloadPdf && record.status === "paid" && (
              <Button
                size="sm"
                variant="outline"
                onClick={handleDownloadClick}
                disabled={isDownloadingPdf}
                aria-busy={isDownloadingPdf}
                className="h-8 text-xs shrink-0"
              >
                {isDownloadingPdf ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" /> Downloading...
                  </>
                ) : (
                  <>
                    <FileText className="w-3.5 h-3.5 mr-1" /> Download PDF
                  </>
                )}
              </Button>
            )}
          </div>
        </div>

        {/* Blockers alert if any */}
        {record.approvalBlocked && (
          <div className="p-3.5 rounded-xl bg-destructive/10 border border-destructive/20 text-xs text-destructive space-y-1">
            <div className="font-bold flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>Approval Blocked — Action Required</span>
            </div>
            <ul className="list-disc pl-5 space-y-0.5 text-[11px]">
              {record.approvalBlockReasons.map((reason, i) => (
                <li key={i}>{reason}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Audit Metadata Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="p-3 rounded-lg border bg-background">
            <span className="text-muted-foreground block text-[11px]">Payroll Period</span>
            <span className="font-semibold text-foreground">{record.monthYear}</span>
          </div>

          <div className="p-3 rounded-lg border bg-background">
            <span className="text-muted-foreground block text-[11px]">Cost-Center Branch</span>
            <span className="font-semibold text-foreground">{branch?.name || "Assigned Branch"}</span>
          </div>

          <div className="p-3 rounded-lg border bg-background">
            <span className="text-muted-foreground block text-[11px]">Total Days in Month</span>
            <span className="font-semibold font-mono text-foreground">{att.totalDaysInMonth} days</span>
          </div>

          <div className="p-3 rounded-lg border bg-background">
            <span className="text-muted-foreground block text-[11px]">Eligible Employment</span>
            <span className="font-semibold font-mono text-foreground">{att.eligibleDays} days</span>
          </div>
        </div>

        {/* Step-by-Step Attendance-Driven Mathematical Transparency */}
        <div className="border rounded-xl p-4 bg-background space-y-3">
          <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            1. Attendance-Driven Salary Calculation
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="p-3 rounded-lg bg-muted/35 border space-y-1">
              <span className="text-[11px] text-muted-foreground block">Daily Rate</span>
              <div className="font-mono font-bold text-sm tabular-nums text-foreground">
                ₹{(calc.dailySalaryRate || structure.baseSalary / att.totalDaysInMonth).toFixed(2)}
                <span className="text-[11px] font-normal text-muted-foreground"> / day</span>
              </div>
              <span className="text-[10px] text-muted-foreground font-mono block">
                ₹{structure.baseSalary.toLocaleString()} ÷ {att.totalDaysInMonth} days
              </span>
            </div>

            <div className="p-3 rounded-lg bg-muted/35 border space-y-1">
              <span className="text-[11px] text-muted-foreground block">Payable Days</span>
              <div className="font-mono font-bold text-sm tabular-nums text-blue-600">
                {att.payableDays ?? att.presentDays + att.paidLeaveDays} days
              </div>
              <span className="text-[10px] text-muted-foreground font-mono block">
                {att.presentDays} present + {att.paidLeaveDays} paid leave
              </span>
            </div>

            <div className="p-3 rounded-lg bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-200/60 space-y-1">
              <span className="text-[11px] text-emerald-800 dark:text-emerald-300 block">Prorated Base Salary</span>
              <div className="font-mono font-bold text-sm tabular-nums text-emerald-600">
                ₹{(calc.proratedBaseSalary || calc.grossBaseSalary).toLocaleString()}
              </div>
              <span className="text-[10px] text-emerald-700/80 dark:text-emerald-400/80 font-mono block">
                Daily Rate × Payable Days
              </span>
            </div>
          </div>
        </div>

        {/* Paid Leave Entitlement Transparency */}
        <div className="border rounded-xl p-4 bg-background space-y-3">
          <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            2. Paid Leave Entitlement Consumption
          </h4>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="p-2.5 rounded-lg border bg-muted/20">
              <span className="block text-[11px] text-muted-foreground">Annual Entitlement</span>
              <span className="font-bold text-sm text-foreground">
                {att.paidLeaveEntitlement ?? (structure.paidLeavePolicy?.annualEntitlement ?? 0)} days
              </span>
            </div>
            <div className="p-2.5 rounded-lg border bg-muted/20">
              <span className="block text-[11px] text-muted-foreground">Previously Consumed</span>
              <span className="font-bold text-sm text-foreground">
                {att.previouslyConsumedPaidLeave ?? 0} days
              </span>
            </div>
            <div className="p-2.5 rounded-lg border bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200/50">
              <span className="block text-[11px] text-emerald-800 dark:text-emerald-300">Paid Leave This Period</span>
              <span className="font-bold text-sm text-emerald-600">
                {att.paidLeaveDays} days
              </span>
            </div>
            <div className="p-2.5 rounded-lg border bg-red-50 dark:bg-red-950/40 border-red-200/50">
              <span className="block text-[11px] text-red-800 dark:text-red-300">Unpaid Leave (LOP)</span>
              <span className="font-bold text-sm text-red-600">
                {att.unpaidLeaveDays} days
              </span>
            </div>
          </div>
        </div>

        {/* Attendance & Leave Ingestion Summary */}
        <div className="border rounded-xl p-4 bg-background space-y-3">
          <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            3. Attendance Muster Roll & Leave Records
          </h4>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="p-2.5 rounded-lg bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300 border border-emerald-200/50">
              <span className="block text-[11px]">Present Punches</span>
              <span className="font-bold text-base">{att.presentDays}</span>
            </div>

            <div className="p-2.5 rounded-lg bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300 border border-amber-200/50">
              <span className="block text-[11px]">Late Arrivals</span>
              <span className="font-bold text-base">{att.lateDays}</span>
            </div>

            <div className="p-2.5 rounded-lg bg-blue-50 text-blue-800 dark:bg-blue-950/40 dark:text-blue-300 border border-blue-200/50">
              <span className="block text-[11px]">Approved Paid Leave</span>
              <span className="font-bold text-base">{att.paidLeaveDays}</span>
            </div>

            <div className="p-2.5 rounded-lg bg-red-50 text-red-800 dark:bg-red-950/40 dark:text-red-300 border border-red-200/50">
              <span className="block text-[11px]">Unpaid Leave (LOP)</span>
              <span className="font-bold text-base">{att.unpaidLeaveDays}</span>
            </div>
          </div>
        </div>

        {/* Adjustments Section (if any) */}
        {record.adjustments && record.adjustments.length > 0 && (
          <div className="border rounded-xl p-4 bg-background space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              4. Authorized Manual Adjustments
            </h4>
            <div className="space-y-1.5 text-xs">
              {record.adjustments.map((adj, idx) => (
                <div key={idx} className="p-2.5 rounded-lg bg-muted/40 border flex justify-between items-center">
                  <div>
                    <span
                      className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-bold uppercase mr-2 ${
                        adj.type === "earning"
                          ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                          : "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300"
                      }`}
                    >
                      {adj.type}
                    </span>
                    <span className="font-medium text-foreground">{adj.reason}</span>
                    {adj.reference && (
                      <span className="text-muted-foreground text-[11px] ml-1.5">
                        (Ref: {adj.reference})
                      </span>
                    )}
                  </div>
                  <span
                    className={`font-mono font-bold ${
                      adj.type === "earning" ? "text-emerald-600" : "text-red-500"
                    }`}
                  >
                    {adj.type === "earning" ? "+" : "-"}₹{adj.amount.toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Comprehensive Earnings vs Deductions Table */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Earnings */}
          <div className="border rounded-xl p-4 bg-background space-y-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-600 flex justify-between">
              <span>Gross Earnings</span>
              <span className="font-mono">₹{calc.totalGrossPay.toLocaleString()}</span>
            </h4>
            <div className="text-xs space-y-1.5 pt-1">
              <div className="py-1 border-b space-y-1">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Prorated Base Salary</span>
                  <span className="font-mono font-medium">₹{calc.grossBaseSalary.toLocaleString()}</span>
                </div>
                {(calc.unpaidLeaveDeduction > 0 || (record.attendanceSummarySnapshot?.unpaidLeaveDays || 0) > 0) && (
                  <div className="flex justify-between items-center pl-3 text-[11px] text-muted-foreground/80">
                    <span>
                      ↳ Unpaid Leave (LOP): {record.attendanceSummarySnapshot?.unpaidLeaveDays || 0} day
                      {(record.attendanceSummarySnapshot?.unpaidLeaveDays || 0) === 1 ? "" : "s"} (already excluded from base)
                    </span>
                    <span className="font-mono tabular-nums">
                      ₹{calc.unpaidLeaveDeduction.toLocaleString()}
                    </span>
                  </div>
                )}
              </div>
              {(structure.allowances || []).map((a, i) => (
                <div key={i} className="flex justify-between py-1 border-b">
                  <span className="text-muted-foreground">{a.name}</span>
                  <span className="font-mono font-medium text-emerald-600">+₹{a.amount.toLocaleString()}</span>
                </div>
              ))}
              {(calc.totalAdjustmentsEarning || 0) > 0 && (
                <div className="flex justify-between py-1 border-b">
                  <span className="text-muted-foreground">Manual Adjustments (Earnings)</span>
                  <span className="font-mono font-medium text-emerald-600">
                    +₹{(calc.totalAdjustmentsEarning || 0).toLocaleString()}
                  </span>
                </div>
              )}
              {attendanceIncentiveInPaise > 0 && (
                <div className="flex justify-between py-1 border-b">
                  <span className="text-muted-foreground">
                    Verified attendance incentive
                    {record.incentiveEvaluationIds?.length
                      ? ` (${record.incentiveEvaluationIds.length} evaluation${record.incentiveEvaluationIds.length === 1 ? "" : "s"})`
                      : ""}
                  </span>
                  <span className="font-mono font-medium text-emerald-600">
                    +{formatPaise(attendanceIncentiveInPaise)}
                  </span>
                </div>
              )}
              {(record.incentiveLedgerGrossInPaise || 0) > 0 && (
                <div className="space-y-2 border-b py-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground truncate">
                      Commission Ledger ({record.incentiveLedgerEntryIds?.length || 0} entries)
                    </span>
                    <span className="font-mono font-medium tabular-nums text-emerald-600 shrink-0">
                      +{formatPaise(record.incentiveLedgerGrossInPaise ?? record.incentiveLedgerAmountInPaise ?? 0)}
                    </span>
                  </div>
                  {(record.incentiveLedgerClawbackInPaise || 0) > 0 && (
                    <div className="flex items-center justify-between gap-2 text-amber-700">
                      <span className="truncate">
                        Clawbacks Reflected ({record.incentiveLedgerClawbackEntryIds?.length || 0})
                      </span>
                      <span className="font-mono tabular-nums shrink-0">
                        −{formatPaise(record.incentiveLedgerClawbackInPaise || 0)}
                      </span>
                    </div>
                  )}
                  {(record.incentiveLedgerEntries?.length || 0) > 0 && (
                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={() => setShowCommissionBreakdown((prev) => !prev)}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline cursor-pointer"
                      >
                        {showCommissionBreakdown ? (
                          <>
                            <ChevronUp className="w-3.5 h-3.5" />
                            Hide breakdown ({record.incentiveLedgerEntries!.length} entries)
                          </>
                        ) : (
                          <>
                            <ChevronDown className="w-3.5 h-3.5" />
                            View breakdown by source ({record.incentiveLedgerEntries!.length} entries)
                          </>
                        )}
                      </button>

                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Deductions */}
          <div className="border rounded-xl p-4 bg-background space-y-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-red-500 flex justify-between">
              <span>Total Deductions</span>
              <span className="font-mono">-₹{calc.totalDeductions.toLocaleString()}</span>
            </h4>
            <div className="text-xs space-y-1.5 pt-1">
              {(structure.deductions || []).length === 0 ? (
                <div className="py-1 text-muted-foreground/80">No fixed deductions</div>
              ) : (
                (structure.deductions || []).map((d, i) => (
                  <div key={i} className="flex justify-between py-1 border-b">
                    <span className="text-muted-foreground">{d.name}</span>
                    <span className="font-mono font-medium text-red-500">-₹{d.amount.toLocaleString()}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Full-Width Commission Ledger Breakdown (Progressive Disclosure) */}
        {showCommissionBreakdown && (record.incentiveLedgerEntries?.length || 0) > 0 && (
          <div className="rounded-xl border border-border bg-background overflow-hidden">
            <div className="px-4 py-2.5 bg-muted/40 border-b flex items-center justify-between">
              <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Commission Ledger Breakdown ({record.incentiveLedgerEntries!.length} entries)
              </h4>
              <span className="text-xs font-mono font-semibold tabular-nums text-emerald-600">
                +{formatPaise(record.incentiveLedgerAmountInPaise || 0)}
              </span>
            </div>

            {/* Grouped summary by sourceType */}
            <div className="p-3 bg-muted/20 border-b border-border/60 space-y-2">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Summary by Source
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {Object.entries(
                  record.incentiveLedgerEntries!.reduce<
                    Record<string, { count: number; payableInPaise: number }>
                  >((acc, entry) => {
                    const key = entry.sourceType.replace(/_/g, " ");
                    if (!acc[key]) acc[key] = { count: 0, payableInPaise: 0 };
                    acc[key].count += 1;
                    acc[key].payableInPaise += entry.payableAmountInPaise;
                    return acc;
                  }, {}),
                ).map(([sourceLabel, group]) => (
                  <div
                    key={sourceLabel}
                    className="flex items-center justify-between gap-2 rounded-lg bg-background border border-border/60 px-3 py-2 text-xs"
                  >
                    <span className="capitalize font-medium text-foreground truncate">
                      {sourceLabel}{" "}
                      <span className="text-muted-foreground font-normal">
                        ({group.count})
                      </span>
                    </span>
                    <span className="font-mono font-semibold tabular-nums text-emerald-600 shrink-0">
                      +{formatPaise(group.payableInPaise)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Bounded scrollable aligned table of individual entries */}
            <div className="max-h-52 overflow-y-auto">
              <table className="w-full text-xs border-collapse">
                <thead className="sticky top-0 bg-muted/95 backdrop-blur-xs border-b border-border/60 text-[10px] uppercase tracking-wider text-muted-foreground">
                  <tr>
                    <th className="text-left font-medium px-4 py-2">Source</th>
                    <th className="text-right font-medium px-4 py-2">Gross / Clawback</th>
                    <th className="text-right font-medium px-4 py-2">Net Payable</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  {record.incentiveLedgerEntries!.map((entry) => (
                    <tr key={entry.ledgerEntryId} className="hover:bg-muted/30">
                      <td className="px-4 py-2 text-muted-foreground">
                        <span className="capitalize text-foreground">
                          {entry.sourceType.replace(/_/g, " ")}
                        </span>{" "}
                        <span
                          className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground"
                          title={`Ledger Entry ID: ${entry.ledgerEntryId}`}
                        >
                          Ref #{entry.ledgerEntryId.slice(-8).toUpperCase()}
                        </span>
                      </td>
                      <td className="px-4 py-2 text-right font-mono tabular-nums text-muted-foreground">
                        {formatPaise(entry.sourceAmountInPaise)}
                        {entry.clawbackAmountInPaise > 0 && (
                          <span className="text-amber-700">
                            {" "}− {formatPaise(entry.clawbackAmountInPaise)}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2 text-right font-mono font-semibold tabular-nums text-emerald-600">
                        {formatPaise(entry.payableAmountInPaise)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Final Net Payable Card */}
        <div className="p-4 rounded-xl bg-primary/5 border border-primary/20 flex justify-between items-center">
          <div>
            <div className="text-xs font-bold text-foreground uppercase tracking-wider">Net Amount Disbursable</div>
            <div className="text-xs text-muted-foreground">
              Total Gross (₹{calc.totalGrossPay.toLocaleString()}) − Total Deductions (₹{calc.totalDeductions.toLocaleString()})
            </div>
          </div>
          <div className="text-2xl font-extrabold font-mono text-primary">
            ₹{calc.netPayable.toLocaleString()}
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <Button variant="outline" size="sm" onClick={onClose}>
            Close Breakdown
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
