"use client";

import React, { useState } from "react";
import { useApproveDayClosure } from "../hooks";
import {
  useReopenApprovedClosure,
  useReturnClosureForCorrection,
} from "../hooks/useCashRegister";
import { DayClosure } from "../types/finance.types";
import { FINANCE_CONFIG } from "../config/finance.config";
import {
  formatCurrency,
  formatInBranchTimezone,
  formatPaiseCurrency,
} from "@/lib/formatters";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { hasPermission } from "@/lib/permissions";
import { getErrorMessage } from "@/lib/api/errors";
import { toast } from "sonner";
import {
  CheckCircle2,
  AlertCircle,
  Clock,
  User,
  CreditCard,
  Banknote,
  QrCode,
  Layers,
  ShieldCheck,
  Lock,
} from "lucide-react";

interface ClosureDetailsModalProps {
  closure: DayClosure;
  isOpen: boolean;
  onClose: () => void;
  onUpdated: () => void;
}

export function getLatestCorrectionReason(closure: DayClosure): string {
  return [...(closure.revisionHistory || [])]
    .reverse()
    .find((revision) => revision.revisionType === "submitted_correction")
    ?.reason?.trim() || "";
}

export function canApproveClosure(closure: DayClosure): boolean {
  return closure.status === "submitted";
}

function formatAuditTimestamp(value?: string | null, branchTimezone?: string): string {
  return formatInBranchTimezone(
    value,
    branchTimezone || "Asia/Kolkata",
    { year: "numeric", month: "short", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: true },
    "Not recorded"
  );
}

function formatOpeningPaise(value?: number): string {
  return typeof value === "number"
    ? formatPaiseCurrency(value)
    : "Not recorded";
}

function formatOpeningDifference(value?: number): string {
  if (typeof value !== "number") return "Not recorded";
  return value > 0
    ? `+${formatPaiseCurrency(value)}`
    : formatPaiseCurrency(value);
}

function getOpeningDifferenceClass(value?: number): string {
  if (typeof value !== "number" || value === 0) {
    return "text-muted-foreground";
  }
  return value > 0
    ? "text-emerald-600 dark:text-emerald-400"
    : "text-rose-600 dark:text-rose-400";
}

export default function ClosureDetailsModal({
  closure,
  isOpen,
  onClose,
  onUpdated,
}: ClosureDetailsModalProps) {
  const { user } = useAuth();
  const canApprove = hasPermission(user, FINANCE_CONFIG.permissions.edit);

  const [managerNotes, setManagerNotes] = useState(closure.managerNotes || "");
  const [actionReason, setActionReason] = useState("");
  const [error, setError] = useState<string | null>(null);

  const returnMutation = useReturnClosureForCorrection();
  const reopenMutation = useReopenApprovedClosure();

  const submittedByObj = closure.submittedBy as
    | { _id?: string; id?: string }
    | string
    | undefined;
  const submittedById =
    typeof submittedByObj === "string"
      ? submittedByObj
      : submittedByObj?._id || submittedByObj?.id;
  const currentUserId =
    user?.id || (user as { _id?: string } | null)?._id;
  const closureId = closure.id;
  const isSelfSubmitted = Boolean(
    submittedById && currentUserId && submittedById === currentUserId
  );

  // Canonical Mutation Hook
  const approveMutation = useApproveDayClosure();

  const isApproved = closure.status === "approved";
  const hasSubmission = Boolean(closure.submittedAt);
  const correctionReason = getLatestCorrectionReason(closure);
  const isSubmitted = canApproveClosure(closure);
  const statusLabel =
    closure.status === "correction_required"
      ? "Returned for Correction"
      : closure.status === "reopened"
        ? "Reopened for Correction"
        : closure.status === "submitted"
          ? "Submitted (Pending Review)"
          : closure.status === "open"
            ? "Open — In Progress"
            : "Approved by Manager";
  const isBalanced = closure.reconciliationResult === "balanced";

  const handleApprove = () => {
    setError(null);
    approveMutation.mutate(
      { id: closure.id, managerNotes },
      {
        onSuccess: () => {
          toast.success("Register closure approved and locked.");
          onUpdated();
        },
        onError: (err: unknown) => {
          const message = getErrorMessage(err, "Failed to approve day closure");
          setError(message);
          toast.error(message);
        },
      }
    );
  };

  const renderTenderRow = (
    label: string,
    icon: React.ReactNode,
    system: number,
    counted: number,
    delta: number
  ) => {
    return (
      <tr className="border-b border-border/60 text-xs">
        <td className="py-2.5 font-medium flex items-center gap-2">
          {icon}
          <span>{label}</span>
        </td>
        <td className="py-2.5 font-mono text-muted-foreground">{formatCurrency(system)}</td>
        <td className="py-2.5 font-mono font-medium">{formatCurrency(counted)}</td>
        <td className="py-2.5 font-mono font-bold text-right">
          <span
            className={
              delta === 0
                ? "text-muted-foreground"
                : delta > 0
                ? "text-emerald-600 dark:text-emerald-400"
                : "text-rose-600 dark:text-rose-400"
            }
          >
            {delta > 0 ? `+${formatCurrency(delta)}` : formatCurrency(delta)}
          </span>
        </td>
      </tr>
    );
  };

  return (
    <Dialog
      isOpen={isOpen}
      onClose={onClose}
      title={`Register Drawer Audit — ${closure.businessDate}`}
      maxWidth="2xl"
    >
      <div className="p-6 space-y-6">
        {/* Verification Overview Banner */}
        <div className="flex flex-wrap items-center justify-between gap-3 p-4 bg-muted/40 rounded-xl border border-border">
          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold ${
                !hasSubmission
                  ? "bg-muted text-muted-foreground border border-border"
                  : isBalanced
                    ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20"
                    : "bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20"
              }`}
            >
              {!hasSubmission ? (
                <>
                  <Clock className="h-3.5 w-3.5" />
                  Awaiting End-of-Day Count
                </>
              ) : isBalanced ? (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Exact Match (Balanced)
                </>
              ) : (
                <>
                  <AlertCircle className="h-3.5 w-3.5" />
                  Amount Difference (Discrepant)
                </>
              )}
            </span>

            <span
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium ${
                isApproved
                  ? "bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20"
                  : "bg-yellow-500/10 text-yellow-600 dark:text-yellow-400 border border-yellow-500/20"
              }`}
            >
              {statusLabel}
            </span>
          </div>

          <div className="text-xs text-muted-foreground font-mono">
            {closure.branchTimezone}
          </div>
        </div>

        {/* Opening Reconciliation */}
        <div className="border border-border rounded-xl overflow-hidden bg-card">
          <div className="bg-muted/40 px-4 py-2 border-b border-border text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Opening Reconciliation
          </div>
          <div className="p-4 grid gap-4 sm:grid-cols-3">
            <div>
              <p className="text-xs text-muted-foreground">Expected opening cash</p>
              <p className="mt-1 font-mono text-sm font-medium text-foreground">
                {formatOpeningPaise(closure.opening?.expectedOpeningCashPaise)}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Actual physical opening cash</p>
              <p className="mt-1 font-mono text-sm font-medium text-foreground">
                {formatOpeningPaise(closure.opening?.physicalOpeningCashPaise)}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Opening difference</p>
              <p
                className={`mt-1 font-mono text-sm font-bold ${getOpeningDifferenceClass(
                  closure.opening?.openingDeltaPaise
                )}`}
              >
                {formatOpeningDifference(closure.opening?.openingDeltaPaise)}
              </p>
            </div>
          </div>

          {closure.opening?.openingDiscrepancyReason && (
            <div className="mx-4 mb-4 bg-amber-500/10 border border-amber-500/25 rounded-xl p-3 text-xs space-y-1">
              <span className="font-semibold text-amber-800 dark:text-amber-300 block">
                Opening discrepancy reason:
              </span>
              <p className="text-amber-900 dark:text-amber-200 whitespace-pre-wrap">
                {closure.opening.openingDiscrepancyReason}
              </p>
            </div>
          )}

          <div className="border-t border-border px-4 py-3 space-y-2 text-xs">
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <User className="h-3.5 w-3.5" />
                <span>Opened by:</span>
              </span>
              <span className="font-medium text-foreground">
                {closure.opening?.openedBy?.name || "Unknown user"}
                {closure.opening?.openedBy?.email
                  ? ` (${closure.opening.openedBy.email})`
                  : ""}
              </span>
            </div>
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5" />
                <span>Opened at:</span>
              </span>
              <span className="font-mono text-foreground">
                {formatAuditTimestamp(
                  closure.opening?.openedAt,
                  closure.branchTimezone
                )}
              </span>
            </div>
          </div>

          {closure.opening?.managerOverrideReason && (
            <div className="border-t border-border px-4 py-3 text-xs space-y-1">
              <span className="font-semibold text-muted-foreground block">
                Manager override reason:
              </span>
              <p className="text-foreground whitespace-pre-wrap">
                {closure.opening.managerOverrideReason}
              </p>
            </div>
          )}
        </div>

        {/* Tender-by-tender Reconciliation Table */}
        {hasSubmission ? (
        <div className="border border-border rounded-xl overflow-hidden bg-card">
          <div className="bg-muted/40 px-4 py-2 border-b border-border text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Tender-by-Tender Breakdown
          </div>
          <div className="p-4">
            <table className="w-full">
              <thead>
                <tr className="text-left text-[11px] text-muted-foreground uppercase border-b border-border pb-1">
                  <th className="pb-2">Payment Tender</th>
                  <th className="pb-2">System Expected</th>
                  <th className="pb-2">Physical Counted</th>
                  <th className="pb-2 text-right">Difference</th>
                </tr>
              </thead>
              <tbody>
                {renderTenderRow(
                  "Physical Cash in Drawer",
                  <Banknote className="h-4 w-4 text-emerald-500" />,
                  closure.systemTotals?.cash || 0,
                  closure.physicalCounts?.cash || 0,
                  closure.discrepancy?.cashDelta || 0
                )}
                {renderTenderRow(
                  "Credit / Debit Card Slips",
                  <CreditCard className="h-4 w-4 text-blue-500" />,
                  closure.systemTotals?.card || 0,
                  closure.physicalCounts?.card || 0,
                  closure.discrepancy?.cardDelta || 0
                )}
                {renderTenderRow(
                  "UPI & QR Settlements",
                  <QrCode className="h-4 w-4 text-indigo-500" />,
                  closure.systemTotals?.upi || 0,
                  closure.physicalCounts?.upi || 0,
                  closure.discrepancy?.upiDelta || 0
                )}
                {renderTenderRow(
                  "Other Tenders",
                  <Layers className="h-4 w-4 text-slate-500" />,
                  closure.systemTotals?.other || 0,
                  closure.physicalCounts?.other || 0,
                  closure.discrepancy?.otherDelta || 0
                )}
              </tbody>
              <tfoot>
                <tr className="font-bold text-xs pt-2">
                  <td className="pt-3">Total Net Drawer Collections</td>
                  <td className="pt-3 font-mono text-muted-foreground">
                    {formatCurrency(closure.systemTotals?.netExpected || 0)}
                  </td>
                  <td className="pt-3 font-mono text-foreground">
                    {formatCurrency(closure.physicalCounts?.totalCounted || 0)}
                  </td>
                  <td className="pt-3 font-mono text-right font-bold text-sm">
                    <span
                      className={
                        (closure.discrepancy?.totalDelta || 0) === 0
                          ? "text-muted-foreground"
                          : (closure.discrepancy?.totalDelta || 0) > 0
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-rose-600 dark:text-rose-400"
                      }
                    >
                      {(closure.discrepancy?.totalDelta || 0) > 0
                        ? `+${formatCurrency(closure.discrepancy?.totalDelta || 0)}`
                        : formatCurrency(closure.discrepancy?.totalDelta || 0)}
                    </span>
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
        ) : (
          <div className="rounded-xl border border-dashed border-border bg-muted/20 p-6 text-center">
            <Clock className="mx-auto h-5 w-5 text-muted-foreground" />
            <p className="mt-2 text-sm font-semibold text-foreground">No closing count has been submitted</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Tender totals, differences, and cashier sign-off will appear after the end-of-day closing is submitted.
            </p>
          </div>
        )}

        {/* Cashier Discrepancy Justification */}
        {closure.discrepancy?.reason && (
          <div className="bg-amber-500/10 border border-amber-500/25 rounded-xl p-4 text-xs space-y-1">
            <span className="font-semibold text-amber-800 dark:text-amber-300 block">
              Cashier&apos;s Difference Explanation:
            </span>
            <p className="text-amber-900 dark:text-amber-200 whitespace-pre-wrap">
              {closure.discrepancy.reason}
            </p>
          </div>
        )}

        {correctionReason && (
          <div className="bg-destructive/10 border border-destructive/25 rounded-xl p-4 text-xs space-y-1">
            <span className="font-semibold text-destructive block">
              Manager Correction Reason:
            </span>
            <p className="text-foreground whitespace-pre-wrap">{correctionReason}</p>
          </div>
        )}

        {/* Audit Sign-Off Details */}
        {(hasSubmission || isApproved) && (
        <div className="bg-muted/20 border border-border rounded-xl p-4 space-y-2 text-xs">
          {hasSubmission && (
            <>
              <div className="flex items-center justify-between text-muted-foreground">
                <span className="flex items-center gap-1.5"><User className="h-3.5 w-3.5" /><span>Submitted By:</span></span>
                <span className="font-medium text-foreground">{closure.submittedBy?.name || "Unknown user"}{closure.submittedBy?.email ? ` (${closure.submittedBy.email})` : ""}</span>
              </div>
              <div className="flex items-center justify-between text-muted-foreground">
                <span className="flex items-center gap-1.5"><Clock className="h-3.5 w-3.5" /><span>Submitted At:</span></span>
                <span className="font-mono text-foreground">{formatAuditTimestamp(closure.submittedAt, closure.branchTimezone)}</span>
              </div>
            </>
          )}

          {isApproved && (
            <>
              <div className="pt-2 border-t border-border flex items-center justify-between text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 text-blue-500" />
                  <span>Approved By Manager:</span>
                </span>
                <span className="font-medium text-foreground">
                  {closure.approvedBy?.name || "Manager"} ({closure.approvedBy?.email || ""})
                </span>
              </div>
              <div className="flex items-center justify-between text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5 text-blue-500" />
                  <span>Approved At:</span>
                </span>
                <span className="font-mono text-foreground">
                  {formatAuditTimestamp(closure.approvedAt, closure.branchTimezone)}
                </span>
              </div>
              {closure.managerNotes && (
                <div className="pt-2 text-xs">
                  <span className="font-medium text-muted-foreground block mb-0.5">Manager Notes:</span>
                  <p className="text-foreground italic">{closure.managerNotes}</p>
                </div>
              )}
            </>
          )}
        </div>
        )}

        {/* Manager Sign-Off Section */}
        {!isApproved && canApprove && isSubmitted && !isSelfSubmitted && (
          <div className="p-4 bg-blue-500/5 border border-blue-500/20 rounded-xl space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-blue-900 dark:text-blue-200">
              <Lock className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              <span>Manager Final Sign-Off & Lock</span>
            </div>
            <p className="text-xs text-muted-foreground">
              Signing off permanently locks this register closure record. Counted amounts and
              any explanation given by the cashier are permanently preserved for audit.
            </p>

            <div>
              <label className="block text-xs font-medium text-foreground mb-1">
                Manager Review Remarks (Optional)
              </label>
              <Textarea
                value={managerNotes}
                onChange={(e) => setManagerNotes(e.target.value)}
                placeholder="Add physical safe confirmation notes or review comments..."
                rows={2}
                className="text-xs"
              />
            </div>

            {closure.status === "submitted" && (
              <div>
                <label className="block text-xs font-medium text-foreground mb-1">
                  Correction Reason (Required to Return — min 10 characters)
                </label>
                <Textarea
                  value={actionReason}
                  onChange={(e) => setActionReason(e.target.value)}
                  placeholder="Explain what needs to be corrected before resubmission..."
                  rows={2}
                  className="text-xs"
                />
              </div>
            )}

            {error && (
              <div className="text-xs text-destructive bg-destructive/10 p-2.5 rounded-lg">
                {error}
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-2 pt-2">
              {closure.status === "submitted" && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    if (actionReason.trim().length < 10) {
                      setError("Please enter a correction reason (at least 10 characters).");
                      return;
                    }
                    setError(null);
                    returnMutation.mutate(
                      { id: closureId, reason: actionReason.trim() },
                      {
                        onSuccess: () => {
                          toast.success("Register closure returned for correction.");
                          setActionReason("");
                          onUpdated();
                          onClose();
                        },
                        onError: (err) => {
                          const message = getErrorMessage(err);
                          setError(message);
                          toast.error(message);
                        },
                      }
                    );
                  }}
                  disabled={returnMutation.isPending}
                  className="text-xs"
                >
                  {returnMutation.isPending ? "Returning..." : "Return for Correction"}
                </Button>
              )}
              <Button
                variant="default"
                size="sm"
                onClick={handleApprove}
                disabled={approveMutation.isPending}
                className="bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs"
              >
                {approveMutation.isPending ? "Locking Closure..." : "Approve & Lock Register"}
              </Button>
            </div>
          </div>
        )}

        {!isApproved && canApprove && isSubmitted && isSelfSubmitted && (
          <div className="rounded-xl border border-amber-500/25 bg-amber-500/10 p-4 text-sm text-amber-900 dark:text-amber-200">
            <p className="font-semibold">Approval assigned to another manager</p>
            <p className="mt-1 text-xs">
              You submitted this closure, so you cannot approve it. Another authorized manager must approve it or return it for correction.
            </p>
          </div>
        )}

        {/* Audited Reopen Section for Approved Closures */}
        {isApproved && canApprove && (
          <div className="p-4 bg-amber-500/5 border border-amber-500/25 rounded-xl space-y-3">
            <p className="text-xs font-semibold text-amber-900 dark:text-amber-200">
              Audited Reopen (Late Transactions / Corrections)
            </p>
            <Textarea
              value={actionReason}
              onChange={(e) => setActionReason(e.target.value)}
              placeholder="Enter mandatory audit reason (min 10 characters) to reopen..."
              rows={2}
              className="text-xs"
            />
            {closure.status === "submitted" && (
              <div>
                <label className="block text-xs font-medium text-foreground mb-1">
                  Correction Reason (Required to Return — min 10 characters)
                </label>
                <Textarea
                  value={actionReason}
                  onChange={(e) => setActionReason(e.target.value)}
                  placeholder="Explain what needs to be corrected before resubmission..."
                  rows={2}
                  className="text-xs"
                />
              </div>
            )}

            {error && (
              <div className="text-xs text-destructive bg-destructive/10 p-2.5 rounded-lg">
                {error}
              </div>
            )}
            <div className="flex justify-end">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  if (actionReason.trim().length < 10) {
                    setError("Reopen reason must be at least 10 characters.");
                    return;
                  }
                  setError(null);
                  reopenMutation.mutate(
                    { id: closureId, reason: actionReason.trim() },
                    {
                      onSuccess: () => {
                        toast.success("Approved register closure reopened for correction.");
                        setActionReason("");
                        onUpdated();
                        onClose();
                      },
                      onError: (err) => {
                        const message = getErrorMessage(err);
                        setError(message);
                        toast.error(message);
                      },
                    }
                  );
                }}
                disabled={reopenMutation.isPending}
                className="text-xs"
              >
                {reopenMutation.isPending ? "Reopening..." : "Reopen Approved Day"}
              </Button>
            </div>
          </div>
        )}

        <div className="flex justify-end pt-2">
          <Button variant="outline" size="sm" onClick={onClose} className="text-xs">
            Close
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
