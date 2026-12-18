"use client";

import React, { useEffect, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { useBranchContext } from "@/hooks/useBranchContext";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { hasPermission } from "@/lib/permissions";
import {
  formatPaiseCurrency,
  getBranchTodayDate,
  parseRupeesInputToPaise,
} from "@/lib/formatters";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import {
  useCashRegisterMovements,
  useCashRegisterStatus,
  useCloseCashRegister,
  useCorrectOpeningCash,
} from "../hooks/useCashRegister";
import {
  cashRegisterCloseSchema,
  openingCorrectionSchema,
} from "../schemas/finance.schema";
import type { CashRegisterClosureStatus } from "../types/finance.types";
import CashRegisterSetupCard from "./CashRegisterSetupCard";
import CashRegisterOpeningCard from "./CashRegisterOpeningCard";
import CashRegisterMovementsPanel from "./CashRegisterMovementsPanel";
import {
  AlertTriangle,
  Building2,
  Calculator,
  CheckCircle2,
  Clock,
  CreditCard,
  Lock,
  RotateCcw,
  Smartphone,
  WalletCards,
} from "lucide-react";

type CloseFormValues = z.infer<typeof cashRegisterCloseSchema>;
type OpeningCorrectionFormValues = z.input<typeof openingCorrectionSchema>;

const STATUS_META: Record<
  CashRegisterClosureStatus,
  { label: string; variant: "default" | "secondary" | "destructive" | "outline" }
> = {
  open: { label: "Open — In Progress", variant: "secondary" },
  submitted: { label: "Pending Manager Review", variant: "default" },
  correction_required: { label: "Returned for Correction", variant: "destructive" },
  approved: { label: "Approved & Locked", variant: "outline" },
  reopened: { label: "Reopened for Correction", variant: "destructive" },
};

interface DayClosureFormProps {
  onSuccess?: () => void;
}

export default function DayClosureForm({ onSuccess }: DayClosureFormProps) {
  const { currentBranch, isAllBranchesSelected } = useBranchContext();
  const { user } = useAuth();

  const canCreate = hasPermission(user, "finance.create");
  const canEdit = hasPermission(user, "finance.edit");

  const [businessDate, setBusinessDate] = useState<string>(() =>
    getBranchTodayDate(currentBranch?.timezone)
  );

  useEffect(() => {
    queueMicrotask(() => setBusinessDate(getBranchTodayDate(currentBranch?.timezone)));
  }, [currentBranch?.timezone]);

  const [idempotencyKey, setIdempotencyKey] = useState(() =>
    typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID()
      : `close-${Date.now()}-${Math.random().toString(36).slice(2)}`
  );
  const [showOpeningCorrection, setShowOpeningCorrection] = useState(false);

  const statusQuery = useCashRegisterStatus(businessDate, !isAllBranchesSelected);
  const movementsQuery = useCashRegisterMovements(
    businessDate,
    !isAllBranchesSelected && Boolean(statusQuery.data?.currentClosure)
  );
  const closeMutation = useCloseCashRegister();
  const correctOpeningMutation = useCorrectOpeningCash();

  const {
    register,
    handleSubmit,
    control,
    setValue,
    formState: { errors },
  } = useForm<CloseFormValues>({
    resolver: zodResolver(cashRegisterCloseSchema),
    defaultValues: {
      businessDate,
      physicalCash: "",
      physicalCard: "0.00",
      physicalUpi: "0.00",
      physicalOther: "0.00",
      discrepancyReason: "",
    },
  });

  const {
    register: registerOpeningCorrection,
    handleSubmit: handleOpeningCorrectionSubmit,
    reset: resetOpeningCorrection,
    formState: { errors: openingCorrectionErrors },
  } = useForm<OpeningCorrectionFormValues>({
    resolver: zodResolver(openingCorrectionSchema),
    defaultValues: {
      correctionReason: "",
    },
  });

  const closeOpeningCorrectionDialog = () => {
    if (correctOpeningMutation.isPending) return;
    setShowOpeningCorrection(false);
    resetOpeningCorrection();
  };

  const physicalCashInput = useWatch({ control, name: "physicalCash" });
  const physicalCardInput = useWatch({ control, name: "physicalCard" });
  const physicalUpiInput = useWatch({ control, name: "physicalUpi" });
  const physicalOtherInput = useWatch({ control, name: "physicalOther" });

  useEffect(() => {
    setValue("businessDate", businessDate);
  }, [businessDate, setValue]);

  if (isAllBranchesSelected) {
    return (
      <EmptyState
        icon={Building2}
        title="Select a Specific Branch"
        description="Main Cash Register operations are isolated per branch. Please switch from All Branches to a specific salon branch."
      />
    );
  }

  if (statusQuery.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (statusQuery.isError || !statusQuery.data) {
    return (
      <ErrorState
        title="Unable to Load Main Cash Register"
        description="We could not fetch the register status for this branch."
        retryAction={{
          label: "Retry",
          onClick: () => statusQuery.refetch(),
        }}
      />
    );
  }

  const statusData = statusQuery.data;
  const closure = statusData.currentClosure;
  const correctedOpeningCashPaise =
    statusData.previousApprovedClosure?.remainingRegisterCashPaise ??
    statusData.previousApprovedClosure?.remainingCarryForwardCashPaise ??
    closure?.carryForwardDrift?.revisedPreviousRemainingPaise;
  const hasOpeningCorrectionAvailable =
    closure?.status === "open" &&
    canEdit &&
    Boolean(closure?.carryForwardDrift?.hasUnresolvedDrift) &&
    Boolean(closure?.opening?.previousClosureId) &&
    typeof correctedOpeningCashPaise === "number" &&
    correctedOpeningCashPaise !== closure.opening?.expectedOpeningCashPaise;
  const branchTodayDate = getBranchTodayDate(
    statusData.timezone || currentBranch?.timezone
  );

  const dateSelector = (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-border bg-card p-4">
      <div>
        <h3 className="text-base font-semibold text-foreground">
          Main Cash Register — {currentBranch?.name}
        </h3>
        <p className="text-xs text-muted-foreground">
          Timezone: {statusData.timezone || currentBranch?.timezone || "Asia/Kolkata"}
        </p>
      </div>
      <div className="flex items-center gap-2">
        <label htmlFor="registerBusinessDate" className="text-xs font-medium text-muted-foreground">
          Business Date:
        </label>
        <Input
          id="registerBusinessDate"
          type="date"
          value={businessDate}
          max={branchTodayDate}
          onChange={(e) => {
            if (e.target.value && e.target.value > branchTodayDate) {
              return;
            }
            setBusinessDate(e.target.value);
          }}
          className="w-40 h-9"
        />
      </div>
    </div>
  );

  if (!statusData.isInitialized) {
    return (
      <div className="space-y-4">
        {dateSelector}
        <CashRegisterSetupCard
          businessDate={businessDate}
          canEdit={canEdit}
          legacyReference={statusData.legacyReference}
        />
      </div>
    );
  }

  if (!closure) {
    return (
      <div className="space-y-4">
        {dateSelector}
        <CashRegisterOpeningCard
          businessDate={businessDate}
          expectedOpeningCashPaise={statusData.expectedOpeningCashPaise}
          previousApprovedClosure={statusData.previousApprovedClosure}
          unresolvedPreviousClosures={statusData.unresolvedPreviousClosures}
          missingClosureDates={statusData.missingClosureDates}
          canCreate={canCreate}
          canEdit={canEdit}
        />
      </div>
    );
  }

  const openingPaise =
    closure.opening?.physicalOpeningCashPaise ??
    closure.opening?.expectedOpeningCashPaise ??
    0;
  const cashSalesPaise = statusData.liveTotalsPaise.cashSalesPaise;
  const cashRefundsPaise = statusData.liveTotalsPaise.cashRefundsPaise;
  const transfersOutPaise =
    movementsQuery.data?.totalOutPaise ?? statusData.liveTotalsPaise.transfersOutPaise;
  const expectedClosingCashPaise =
    openingPaise + cashSalesPaise - cashRefundsPaise - transfersOutPaise;

  const parsedPhysicalCashPaise = parseRupeesInputToPaise(physicalCashInput || "", {
    minPaise: 0,
  });
  const parsedPhysicalCardPaise = parseRupeesInputToPaise(physicalCardInput || "", {
    minPaise: 0,
  });
  const parsedPhysicalUpiPaise = parseRupeesInputToPaise(physicalUpiInput || "", {
    minPaise: 0,
  });
  const parsedPhysicalOtherPaise = parseRupeesInputToPaise(physicalOtherInput || "", {
    minPaise: 0,
  });
  const closingDiscrepancyPaise =
    parsedPhysicalCashPaise !== null
      ? parsedPhysicalCashPaise - expectedClosingCashPaise
      : 0;
  const cardDiscrepancyPaise =
    parsedPhysicalCardPaise === null
      ? 0
      : parsedPhysicalCardPaise - statusData.liveTotalsPaise.cardPaise;
  const upiDiscrepancyPaise =
    parsedPhysicalUpiPaise === null
      ? 0
      : parsedPhysicalUpiPaise - statusData.liveTotalsPaise.upiPaise;
  const otherDiscrepancyPaise =
    parsedPhysicalOtherPaise === null
      ? 0
      : parsedPhysicalOtherPaise - statusData.liveTotalsPaise.otherPaise;
  const hasClosingDiscrepancy =
    parsedPhysicalCashPaise !== null &&
    parsedPhysicalCardPaise !== null &&
    parsedPhysicalUpiPaise !== null &&
    parsedPhysicalOtherPaise !== null &&
    (closingDiscrepancyPaise !== 0 ||
      cardDiscrepancyPaise !== 0 ||
      upiDiscrepancyPaise !== 0 ||
      otherDiscrepancyPaise !== 0);
  const tenderDiscrepancies = [
    { label: "Drawer cash", deltaPaise: closingDiscrepancyPaise },
    { label: "Card", deltaPaise: cardDiscrepancyPaise },
    { label: "UPI", deltaPaise: upiDiscrepancyPaise },
    { label: "Other", deltaPaise: otherDiscrepancyPaise },
  ].filter((tender) => tender.deltaPaise !== 0);

  const isEditable =
    closure.status === "open" ||
    closure.status === "correction_required" ||
    closure.status === "reopened";

  const statusMeta = STATUS_META[closure.status as keyof typeof STATUS_META] || STATUS_META.open;
  const latestCorrectionReason =
    [...(closure.revisionHistory || [])]
      .reverse()
      .find((revision) => revision.revisionType === "submitted_correction")
      ?.reason?.trim() || "";

  const onCloseSubmit = (values: CloseFormValues) => {
    const cashPaise = parseRupeesInputToPaise(values.physicalCash, { minPaise: 0 });
    const cardPaise = parseRupeesInputToPaise(values.physicalCard, { minPaise: 0 });
    const upiPaise = parseRupeesInputToPaise(values.physicalUpi, { minPaise: 0 });
    const otherPaise = parseRupeesInputToPaise(values.physicalOther, { minPaise: 0 });

    if (
      cashPaise === null ||
      cardPaise === null ||
      upiPaise === null ||
      otherPaise === null
    ) {
      toast.error("Please enter valid non-negative amounts for all cash and tender counts.");
      return;
    }

    const hasTenderDiscrepancy =
      cashPaise !== expectedClosingCashPaise ||
      cardPaise !== statusData.liveTotalsPaise.cardPaise ||
      upiPaise !== statusData.liveTotalsPaise.upiPaise ||
      otherPaise !== statusData.liveTotalsPaise.otherPaise;

    if (hasTenderDiscrepancy && !values.discrepancyReason?.trim()) {
      toast.error("Please provide a reason for the cash or tender discrepancy.");
      return;
    }

    closeMutation.mutate(
      {
        businessDate: values.businessDate,
        physicalCountsPaise: {
          cashPaise,
          cardPaise,
          upiPaise,
          otherPaise,
        },
        discrepancyReason: values.discrepancyReason?.trim() || undefined,
        idempotencyKey,
      },
      {
        onSuccess: (submittedClosure) => {
          // The closure response stores display amounts in INR; the request uses paise.
          const rupeesToInput = (rupees: number) => Number(rupees || 0).toFixed(2);
          setValue("physicalCash", rupeesToInput(submittedClosure.physicalCounts?.cash || 0));
          setValue("physicalCard", rupeesToInput(submittedClosure.physicalCounts?.card || 0));
          setValue("physicalUpi", rupeesToInput(submittedClosure.physicalCounts?.upi || 0));
          setValue("physicalOther", rupeesToInput(submittedClosure.physicalCounts?.other || 0));
          setValue("discrepancyReason", submittedClosure.discrepancy?.reason || "");
          toast.success("Daily Cash Register closing submitted for manager review.");
          setIdempotencyKey(
            typeof crypto !== "undefined" && crypto.randomUUID
              ? crypto.randomUUID()
              : `close-${Date.now()}-${Math.random().toString(36).slice(2)}`
          );
          onSuccess?.();
        },
        onError: (err: unknown) => {
          const message =
            (err as { response?: { data?: { message?: string } } })?.response?.data
              ?.message || "Failed to submit register closing.";
          toast.error(message);
        },
      }
    );
  };

  const handleCorrectOpening = (values: OpeningCorrectionFormValues) => {
    if (typeof correctedOpeningCashPaise !== "number") {
      toast.error("The corrected opening amount is unavailable.");
      return;
    }

    correctOpeningMutation.mutate(
      {
        id: closure._id,
        payload: {
          correctedOpeningCashPaise,
          correctionReason: values.correctionReason.trim(),
        },
      },
      {
        onSuccess: () => {
          toast.success("Opening cash corrected and carry-forward drift resolved.");
          setShowOpeningCorrection(false);
          resetOpeningCorrection();
          statusQuery.refetch();
          movementsQuery.refetch();
        },
        onError: (err: unknown) => {
          const message =
            (err as { response?: { data?: { message?: string } } })?.response?.data
              ?.message || "Failed to correct opening cash.";
          toast.error(message);
        },
      }
    );
  };

  return (
    <div className="space-y-4">
      {dateSelector}

      {/* Lifecycle Status Banner */}
      <Card className="border-border">
        <CardContent className="pt-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            {closure.status === "approved" ? (
              <CheckCircle2 className="h-5 w-5 text-emerald-600" />
            ) : closure.status === "correction_required" || closure.status === "reopened" ? (
              <RotateCcw className="h-5 w-5 text-destructive" />
            ) : (
              <Clock className="h-5 w-5 text-primary" />
            )}
            <div>
              <div className="flex items-center gap-2">
                <span className="font-semibold text-foreground">Register Status:</span>
                <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">
                {closure.status === "open" &&
                  "Register is open. Record any cash movements and submit your physical closing count at end of day."}
                {closure.status === "submitted" &&
                  "Submitted for manager review. Cash movements and edits are locked until approved or returned."}
                {closure.status === "correction_required" &&
                  "Returned by manager for correction. Review the notes, update counts, and resubmit."}
                {closure.status === "approved" &&
                  "Approved and locked. Reopening requires an authorized manager with an audit reason."}
                {closure.status === "reopened" &&
                  "Reopened for audited correction. Update counts and resubmit for manager re-approval."}
              </p>
              {latestCorrectionReason && (
                <p className="mt-2 rounded-md border border-destructive/20 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                  <span className="font-semibold">Correction reason:</span>{" "}
                  {latestCorrectionReason}
                </p>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Carry-Forward Drift Alert */}
      {(
        closure.carryForwardDrift?.hasUnresolvedDrift ||
        (closure.carryForwardDrift?.hasDrift &&
          closure.carryForwardDrift.status === "pending_review")
      ) && (
          <Card className="border-amber-400 bg-amber-50/70 dark:border-amber-800 dark:bg-amber-950/30">
            <CardHeader className="pb-2">
              <CardTitle className="text-base flex items-center gap-2 text-amber-950 dark:text-amber-200">
                <AlertTriangle className="h-5 w-5" />
                Carry-Forward Drift Detected
              </CardTitle>
              <CardDescription className="text-amber-900/90 dark:text-amber-300">
                The previous day&apos;s approved closing was reopened and revised after this
                day opened. Difference:{" "}
                <span className="font-bold">
                  {formatPaiseCurrency(
                    closure.carryForwardDrift.driftPaise ??
                    closure.carryForwardDrift.driftDeltaPaise ??
                    0
                  )}
                </span>
                .
              </CardDescription>
            </CardHeader>
            {canEdit && (
              <CardContent className="space-y-2">
                {hasOpeningCorrectionAvailable && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setShowOpeningCorrection(true)}
                  >
                    Correct Opening Cash
                  </Button>
                )}
              </CardContent>
            )}
          </Card>
        )}

      {/* Main Cash Register Drawer Summary */}
      <Card className="border-border">
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Calculator className="h-4 w-4 text-primary" />
            Main Cash Register Drawer Summary
          </CardTitle>
          <CardDescription>
            Physical cash only. Operating expenses and Petty Cash are tracked separately and
            never deducted here.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div className="rounded-lg border border-border p-3">
              <p className="text-[11px] uppercase text-muted-foreground">Physical Opening</p>
              <p className="text-base font-bold text-foreground mt-0.5">
                {formatPaiseCurrency(openingPaise)}
              </p>
            </div>
            <div className="rounded-lg border border-border p-3">
              <p className="text-[11px] uppercase text-muted-foreground">+ Cash Sales</p>
              <p className="text-base font-bold text-emerald-600 mt-0.5">
                {formatPaiseCurrency(cashSalesPaise)}
              </p>
            </div>
            <div className="rounded-lg border border-border p-3">
              <p className="text-[11px] uppercase text-muted-foreground">- Cash Refunds</p>
              <p className="text-base font-bold text-destructive mt-0.5">
                {formatPaiseCurrency(cashRefundsPaise)}
              </p>
            </div>
            <div className="rounded-lg border border-border p-3">
              <p className="text-[11px] uppercase text-muted-foreground">- Transfers Out</p>
              <p className="text-base font-bold text-amber-600 mt-0.5">
                {formatPaiseCurrency(transfersOutPaise)}
              </p>
            </div>
            <div className="rounded-lg border border-primary/40 bg-primary/5 p-3 col-span-2 sm:col-span-1">
              <p className="text-[11px] uppercase text-primary font-medium">
                Expected Drawer Cash
              </p>
              <p className="text-base font-bold text-primary mt-0.5">
                {formatPaiseCurrency(expectedClosingCashPaise)}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Cash Movements Panel */}
      <CashRegisterMovementsPanel
        businessDate={businessDate}
        movements={movementsQuery.data?.movements || []}
        totalOutPaise={transfersOutPaise}
        canRecordMovement={canCreate}
        isRegisterEditable={isEditable}
        canConfirmReceiver={canEdit && isEditable}
      />

      {/* Closing Reconciliation Form */}
      <Card className="border-border">
        <CardHeader>
          <CardTitle className="text-base">End-of-Day Physical Cash Reconciliation</CardTitle>
          <CardDescription>
            Count the physical cash remaining in the drawer. Non-cash tenders are reconciled
            separately below.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {!isEditable || !canCreate ? (
            <div className="flex items-center gap-2 rounded-lg border border-border bg-muted/30 p-4 text-sm text-muted-foreground">
              <Lock className="h-4 w-4 shrink-0" />
              <span>
                {!canCreate
                  ? "Read-only access. You do not have permission (finance.create) to submit register closings."
                  : `Register is currently "${statusMeta.label}" and cannot be edited.`}
              </span>
            </div>
          ) : (
            <form onSubmit={handleSubmit(onCloseSubmit)} className="space-y-5">
              <input type="hidden" {...register("businessDate")} />

              <div className="space-y-1.5">
                <label
                  htmlFor="physicalCash"
                  className="text-sm font-medium text-foreground"
                >
                  Physical Drawer Cash Count (INR) <span className="text-destructive">*</span>
                </label>
                <Input
                  id="physicalCash"
                  type="text"
                  inputMode="decimal"
                  placeholder="Enter exact counted drawer cash..."
                  {...register("physicalCash")}
                />
                {errors.physicalCash && (
                  <p className="text-xs text-destructive">{errors.physicalCash.message}</p>
                )}
              </div>

              {hasClosingDiscrepancy && (
                <div className="space-y-3 rounded-lg border border-amber-300 bg-amber-50/60 p-4 dark:border-amber-900 dark:bg-amber-950/20">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" />
                    <div>
                      <p className="text-sm font-semibold text-amber-900 dark:text-amber-200">
                        Reconciliation discrepancy detected
                      </p>
                      <p className="text-xs text-amber-800 dark:text-amber-300">
                        Add a reason before submitting. The affected payment method{tenderDiscrepancies.length === 1 ? " is" : "s are"} shown below.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {tenderDiscrepancies.map((tender) => (
                      <span
                        key={tender.label}
                        className="rounded-md border border-amber-300 bg-background/70 px-2.5 py-1 text-xs font-medium text-amber-950 dark:border-amber-800 dark:bg-background/10 dark:text-amber-100"
                      >
                        {tender.label}: {tender.deltaPaise < 0 ? "Short " : "Over "}
                        {formatPaiseCurrency(Math.abs(tender.deltaPaise))}
                      </span>
                    ))}
                  </div>
                  <label
                    htmlFor="discrepancyReason"
                    className="text-xs font-medium text-foreground block"
                  >
                    Discrepancy Reason <span className="text-destructive">*</span>
                  </label>
                  <Textarea
                    id="discrepancyReason"
                    rows={2}
                    placeholder="Explain why the counted cash or tender total differs from the system..."
                    {...register("discrepancyReason")}
                  />
                </div>
              )}

              <div className="rounded-xl border border-border bg-card p-4 sm:p-5 space-y-4">
                <div className="flex items-start gap-3">
                  <div className="rounded-lg bg-primary/10 p-2 text-primary">
                    <WalletCards className="h-4 w-4" />
                  </div>
                  <div>
                    <h4 className="text-sm font-semibold text-foreground">Non-Cash Tender Reconciliation</h4>
                    <p className="text-xs text-muted-foreground">
                      Enter the settlement amount shown by each payment provider. These amounts do not affect drawer cash.
                    </p>
                  </div>
                </div>
                <div className="grid gap-3 lg:grid-cols-3">
                  {[
                    { id: "physicalCard", name: "Card", hint: "Card terminal settlement", expected: statusData.liveTotalsPaise.cardPaise, delta: cardDiscrepancyPaise, icon: CreditCard },
                    { id: "physicalUpi", name: "UPI", hint: "UPI provider settlement", expected: statusData.liveTotalsPaise.upiPaise, delta: upiDiscrepancyPaise, icon: Smartphone },
                    { id: "physicalOther", name: "Other", hint: "Voucher or other tender", expected: statusData.liveTotalsPaise.otherPaise, delta: otherDiscrepancyPaise, icon: WalletCards },
                  ].map(({ id, name, hint, expected, delta, icon: Icon }) => {
                    const hasVariance = delta !== 0;
                    const fieldError = errors[id as "physicalCard" | "physicalUpi" | "physicalOther"];
                    return (
                      <div key={id} className={`rounded-lg border p-4 transition-colors ${hasVariance ? "border-amber-300 bg-amber-50/40 dark:border-amber-900 dark:bg-amber-950/10" : "border-border bg-muted/20"}`}>
                        <div className="mb-3 flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <Icon className="h-4 w-4 text-primary" />
                            <div>
                              <p className="text-sm font-semibold text-foreground">{name}</p>
                              <p className="text-[11px] text-muted-foreground">{hint}</p>
                            </div>
                          </div>
                          <span className="text-xs font-medium text-muted-foreground">Expected {formatPaiseCurrency(expected)}</span>
                        </div>
                        <label htmlFor={id} className="text-xs font-medium text-foreground">Counted / settled amount (INR)</label>
                        <Input id={id} type="text" inputMode="decimal" className="mt-1.5 bg-background" {...register(id as "physicalCard" | "physicalUpi" | "physicalOther")} />
                        {fieldError ? (
                          <p className="mt-2 text-xs font-medium text-destructive">{fieldError.message}</p>
                        ) : (
                          <p className={`mt-2 text-xs font-medium ${hasVariance ? "text-amber-700 dark:text-amber-300" : "text-emerald-700 dark:text-emerald-400"}`}>
                            {hasVariance ? `${delta < 0 ? "Short" : "Over"} ${formatPaiseCurrency(Math.abs(delta))}` : "Matches expected amount"}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              <Button type="submit" disabled={closeMutation.isPending}>
                {closeMutation.isPending
                  ? "Submitting Closing..."
                  : "Submit Daily Register Closing"}
              </Button>
            </form>
          )}
        </CardContent>
      </Card>

      <Dialog
        isOpen={showOpeningCorrection}
        onClose={closeOpeningCorrectionDialog}
        title="Correct Opening Cash"
        maxWidth="2xl"
      >
        <form
          onSubmit={handleOpeningCorrectionSubmit(handleCorrectOpening)}
          className="space-y-5"
        >
          <div className="rounded-xl border border-border bg-muted/30 p-4">
            <p className="text-xs text-muted-foreground">
              Previous approved closure actual remaining cash
            </p>
            <p className="mt-1 font-mono text-lg font-semibold text-foreground">
              {formatPaiseCurrency(correctedOpeningCashPaise ?? 0)}
            </p>
            {statusData.previousApprovedClosure?.businessDate && (
              <p className="mt-1 text-xs text-muted-foreground">
                Source closure: {statusData.previousApprovedClosure.businessDate}
              </p>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-border p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Current opening
              </p>
              <div className="mt-3 space-y-3">
                <div>
                  <p className="text-xs text-muted-foreground">Expected opening</p>
                  <p className="font-mono text-sm font-semibold">
                    {formatPaiseCurrency(
                      closure.opening?.expectedOpeningCashPaise ?? 0
                    )}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Physical opening</p>
                  <p className="font-mono text-sm font-semibold">
                    {formatPaiseCurrency(
                      closure.opening?.physicalOpeningCashPaise ?? 0
                    )}
                  </p>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-primary/40 bg-primary/5 p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-primary">
                Proposed correction
              </p>
              <div className="mt-3 space-y-3">
                <div>
                  <p className="text-xs text-muted-foreground">
                    Corrected expected opening
                  </p>
                  <p className="font-mono text-sm font-semibold">
                    {formatPaiseCurrency(correctedOpeningCashPaise ?? 0)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">
                    Corrected physical opening
                  </p>
                  <p className="font-mono text-sm font-semibold">
                    {formatPaiseCurrency(correctedOpeningCashPaise ?? 0)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">
                    Resulting opening difference
                  </p>
                  <p className="font-mono text-sm font-semibold">
                    {formatPaiseCurrency(0)}
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="openingCorrectionReason"
              className="text-sm font-medium text-foreground"
            >
              Correction Reason <span className="text-destructive">*</span>
            </label>
            <Textarea
              id="openingCorrectionReason"
              rows={3}
              placeholder="Explain why the opening is being corrected..."
              {...registerOpeningCorrection("correctionReason")}
            />
            {openingCorrectionErrors.correctionReason && (
              <p className="text-xs text-destructive">
                {openingCorrectionErrors.correctionReason.message}
              </p>
            )}
          </div>

          <div className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              onClick={closeOpeningCorrectionDialog}
              disabled={correctOpeningMutation.isPending}
              className="w-full sm:w-auto"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={correctOpeningMutation.isPending}
              className="w-full sm:w-auto"
            >
              {correctOpeningMutation.isPending
                ? "Correcting..."
                : "Confirm Opening Correction"}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
