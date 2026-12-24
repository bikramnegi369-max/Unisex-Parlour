"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type SetStateAction,
} from "react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { formatCurrency } from "@/lib/formatters";
import {
  createRefundCase,
  getRefundContext,
  previewRefund,
  retryRefundReversals,
  settleRefundCase,
  type RefundContextResponse,
  type RefundPreviewResponse,
} from "../api/billing.api";
import type { PaymentMethod, RefundScope, RefundStep } from "../types/billing.types";
import { ConfirmSection } from "./ConfirmSection";
import { RefundHistoryStage } from "./refund/RefundHistoryStage";
import { ReviewSection } from "./ReviewSection";
import { ScopeSection } from "./ScopeSection";

interface RefundDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  invoiceId: string;
  branchId?: string;
  onSuccess?: () => void;
}

const STEPS: Array<{ id: RefundStep; label: string }> = [
  { id: "scope", label: "Refund details" },
  { id: "review", label: "Review impact" },
  { id: "confirm", label: "Confirm" },
  { id: "history", label: "History" },
];

function parseAmountToPaise(value: string): number | null {
  const normalized = value.trim();
  if (!/^\d+(?:\.\d{0,2})?$/.test(normalized)) return null;

  const [wholePart, fractionPart = ""] = normalized.split(".");
  const whole = Number(wholePart);
  const paise = whole * 100 + Number(fractionPart.padEnd(2, "0"));

  return Number.isSafeInteger(paise) ? paise : null;
}

function getErrorMessage(error: unknown, fallback: string): string {
  if (
    error &&
    typeof error === "object" &&
    "response" in error &&
    error.response &&
    typeof error.response === "object" &&
    "data" in error.response &&
    error.response.data &&
    typeof error.response.data === "object" &&
    "message" in error.response.data &&
    typeof error.response.data.message === "string"
  ) {
    return error.response.data.message;
  }
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

export function RefundDialog({
  open,
  onOpenChange,
  invoiceId,
  branchId,
  onSuccess,
}: RefundDialogProps) {
  return (
    <RefundDialogContent
      key={`${invoiceId}:${branchId ?? ""}`}
      open={open}
      onOpenChange={onOpenChange}
      invoiceId={invoiceId}
      branchId={branchId}
      onSuccess={onSuccess}
    />
  );
}

function RefundDialogContent({
  open,
  onOpenChange,
  invoiceId,
  branchId,
  onSuccess,
}: RefundDialogProps) {
  const [context, setContext] = useState<RefundContextResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [step, setStep] = useState<RefundStep>("scope");
  const [scope, setScope] = useState<RefundScope>("full");
  const [selectedItems, setSelectedItems] = useState<Record<string, number>>({});
  const [restockItems, setRestockItems] = useState<Record<string, boolean>>({});
  const [customAmount, setCustomAmount] = useState("");
  const [refundMethod, setRefundMethod] = useState<PaymentMethod>("cash");
  const [reason, setReason] = useState("");
  const [previewData, setPreviewData] = useState<RefundPreviewResponse | null>(
    null,
  );
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [settlingId, setSettlingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const contextRequestId = useRef(0);
  const previewRequestId = useRef(0);
  const createIdempotencyKey = useRef<string | null>(null);

  const refundableBalance = context?.summary.refundableBalancePaise ?? 0;
  const requestedAmountPaise = parseAmountToPaise(customAmount);
  const customAmountError =
    customAmount === ""
      ? undefined
      : requestedAmountPaise === null
        ? "Enter a valid amount with no more than 2 decimal places."
        : requestedAmountPaise <= 0
          ? "Refund amount must be greater than zero."
          : requestedAmountPaise > refundableBalance
            ? "Amount cannot exceed the remaining refundable balance."
            : undefined;
  const eligibleItems = useMemo(
    () =>
      context?.refundableItems.filter(
        (item) =>
          item.isEligible &&
          item.remainingQuantity > 0 &&
          item.maxRefundablePaise > 0,
      ) ?? [],
    [context],
  );

  const previewPayload = useMemo<Record<string, unknown> | null>(() => {
    const branch = branchId ? { branchId } : {};

    if (scope === "amount") {
      if (requestedAmountPaise === null) return null;
      return {
        refundMode: "financial_only",
        requestedAmountPaise,
        ...branch,
      };
    }

    const items =
      scope === "full"
        ? eligibleItems.map((item) => ({
            lineId: item.lineId,
            quantity: item.remainingQuantity,
            ...(item.lineType === "product"
              ? { acceptPhysicalRestock: Boolean(restockItems[item.lineId]) }
              : {}),
          }))
        : Object.entries(selectedItems)
            .filter(([, quantity]) => quantity > 0)
            .map(([lineId, quantity]) => {
              const item = eligibleItems.find((entry) => entry.lineId === lineId);
              return {
                lineId,
                quantity: Math.trunc(quantity),
                ...(item?.lineType === "product"
                  ? { acceptPhysicalRestock: Boolean(restockItems[lineId]) }
                  : {}),
              };
            });

    return { refundMode: "item_linked", items, ...branch };
  }, [
    branchId,
    eligibleItems,
    requestedAmountPaise,
    restockItems,
    scope,
    selectedItems,
  ]);

  const canPreview =
    Boolean(context?.eligibility.isEligible) &&
    reason.trim().length >= 3 &&
    reason.trim().length <= 500 &&
    Boolean(context?.supportedRefundMethods.includes(refundMethod)) &&
    (scope === "amount"
      ? requestedAmountPaise !== null &&
        requestedAmountPaise > 0 &&
        requestedAmountPaise <= refundableBalance
      : scope === "full"
        ? eligibleItems.length > 0
        : Object.values(selectedItems).some(
            (quantity) => Number.isInteger(quantity) && quantity > 0,
          ));

  const invalidatePreview = useCallback(() => {
    previewRequestId.current += 1;
    createIdempotencyKey.current = null;
    setPreviewData(null);
    setIsPreviewing(false);
    setActionError(null);
  }, []);

  const loadContext = useCallback(async () => {
    const requestId = ++contextRequestId.current;
    setIsLoading(true);
    setLoadError(null);

    try {
      const data = await getRefundContext(invoiceId, branchId);
      if (requestId !== contextRequestId.current) return null;

      setContext(data);
      setRefundMethod((currentMethod) =>
        data.supportedRefundMethods.includes(currentMethod)
          ? currentMethod
          : data.supportedRefundMethods[0] ?? currentMethod,
      );
      if (data.reconciliationRequired) {
        setScope("amount");
      }
      if (
        data.refundHistory.length > 0 &&
        (!data.eligibility.isEligible ||
          data.summary.refundableBalancePaise <= 0)
      ) {
        setStep("history");
      }
      return data;
    } catch (error: unknown) {
      if (requestId === contextRequestId.current) {
        setLoadError(getErrorMessage(error, "Unable to load refund details."));
      }
      return null;
    } finally {
      if (requestId === contextRequestId.current) setIsLoading(false);
    }
  }, [branchId, invoiceId]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    const timer = window.setTimeout(() => {
      if (active) void loadContext();
    }, 0);

    return () => {
      active = false;
      window.clearTimeout(timer);
      contextRequestId.current += 1;
    };
  }, [loadContext, open]);

  const updateScope = (nextScope: RefundScope) => {
    if (nextScope === scope) return;
    invalidatePreview();
    setScope(nextScope);
  };

  const updateSelectedItems = (
    update: SetStateAction<Record<string, number>>,
  ) => {
    invalidatePreview();
    setSelectedItems(update);
  };

  const updateRestockItem = (lineId: string, checked: boolean) => {
    invalidatePreview();
    setRestockItems((current) => ({ ...current, [lineId]: checked }));
  };

  const updateCustomAmount = (value: string) => {
    invalidatePreview();
    setCustomAmount(value);
  };

  const updateRefundMethod = (value: PaymentMethod) => {
    if (value === refundMethod) return;
    invalidatePreview();
    setRefundMethod(value);
  };

  const updateReason = (value: string) => {
    invalidatePreview();
    setReason(value);
  };

  const handlePreview = async () => {
    if (!canPreview || !previewPayload || isPreviewing) return;

    const requestId = ++previewRequestId.current;
    setIsPreviewing(true);
    setActionError(null);

    try {
      const result = await previewRefund(invoiceId, previewPayload, branchId);
      if (requestId !== previewRequestId.current) return;
      setPreviewData(result);
      setStep("review");
    } catch (error: unknown) {
      if (requestId === previewRequestId.current) {
        setActionError(
          getErrorMessage(error, "Unable to preview this refund. Please try again."),
        );
      }
    } finally {
      if (requestId === previewRequestId.current) setIsPreviewing(false);
    }
  };

  const handleSubmit = async () => {
    if (!previewData || !previewPayload || isSubmitting) return;

    if (!createIdempotencyKey.current) {
      createIdempotencyKey.current = crypto.randomUUID();
    }

    setIsSubmitting(true);
    setActionError(null);

    try {
      const created = await createRefundCase(
        invoiceId,
        {
          ...previewPayload,
          refundMethod,
          reason: reason.trim(),
        },
        createIdempotencyKey.current,
        branchId,
      );

      const refundCase = created.refundCase;
      const refundCaseId =
        typeof refundCase._id === "string"
          ? refundCase._id
          : typeof refundCase.id === "string"
            ? refundCase.id
            : null;

      if (!refundCaseId) {
        throw new Error(
          "The refund was created, but its reference could not be read. Refresh refund history before retrying.",
        );
      }

      await settleRefundCase(
        invoiceId,
        refundCaseId,
        { refundMethod, ...(branchId ? { branchId } : {}) },
        `refund-settle-${refundCaseId}`,
        branchId,
      );
    } catch (error: unknown) {
      setActionError(
        getErrorMessage(
          error,
          "Unable to complete the refund. You can retry without creating a duplicate.",
        ),
      );
      return;
    } finally {
      setIsSubmitting(false);
    }

    createIdempotencyKey.current = null;
    setPreviewData(null);
    setStep("history");
    toast.success("Refund recorded successfully.");
    onSuccess?.();

    const refreshedContext = await loadContext();
    if (!refreshedContext) {
      toast.info("The refund was recorded, but history could not be refreshed.");
    }
  };

  const handleRetryReversals = async (refundCaseId: string) => {
    setRetryingId(refundCaseId);
    setActionError(null);
    try {
      await retryRefundReversals(invoiceId, refundCaseId, branchId);
      toast.success("Linked refund updates retried.");
      onSuccess?.();
      const refreshedContext = await loadContext();
      if (!refreshedContext) {
        toast.info("Updates were retried, but history could not be refreshed.");
      }
    } catch (error: unknown) {
      setActionError(
        getErrorMessage(error, "Unable to retry the linked refund updates."),
      );
    } finally {
      setRetryingId(null);
    }
  };

  const handleRetrySettlement = async (refundCaseId: string) => {
    setSettlingId(refundCaseId);
    setActionError(null);
    try {
      await settleRefundCase(
        invoiceId,
        refundCaseId,
        branchId ? { branchId } : {},
        `refund-settle-${refundCaseId}`,
        branchId,
      );
      toast.success("Refund settlement recorded.");
      onSuccess?.();
      const refreshedContext = await loadContext();
      if (!refreshedContext) {
        toast.info("Settlement was recorded, but history could not be refreshed.");
      }
    } catch (error: unknown) {
      setActionError(
        getErrorMessage(error, "Unable to record the refund settlement."),
      );
    } finally {
      setSettlingId(null);
    }
  };

  const startAnotherRefund = () => {
    invalidatePreview();
    setScope(context?.reconciliationRequired ? "amount" : "full");
    setSelectedItems({});
    setRestockItems({});
    setCustomAmount("");
    setReason("");
    setStep("scope");
  };

  const handleClose = () => {
    if (isSubmitting || retryingId || settlingId) return;
    previewRequestId.current += 1;
    setIsPreviewing(false);
    onOpenChange(false);
  };

  const stepIndex = STEPS.findIndex(({ id }) => id === step);

  return (
    <Dialog
      isOpen={open}
      onClose={handleClose}
      title={
        context?.invoiceNumber
          ? `Refund invoice ${context.invoiceNumber}`
          : "Issue a refund"
      }
      maxWidth="3xl"
      className="flex max-h-[90vh] flex-col overflow-hidden overflow-y-hidden"
    >
      <div className="-mx-6 -mb-6 flex max-h-[calc(90vh-4.5rem)] min-h-0 flex-1 flex-col overflow-hidden">
        <div className="shrink-0 border-y bg-muted/20 px-6 py-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <ol
              aria-label="Refund process"
              className="flex min-w-0 flex-1 items-center gap-2"
            >
              {STEPS.map(({ id, label }, index) => {
                const isCurrent = id === step;
                const isComplete = index < stepIndex;

                return (
                  <li
                    key={id}
                    aria-current={isCurrent ? "step" : undefined}
                    className="flex min-w-0 items-center gap-2"
                  >
                    <span
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs font-semibold ${
                        isCurrent
                          ? "border-primary bg-primary text-primary-foreground"
                          : isComplete
                            ? "border-emerald-600 bg-emerald-600 text-white"
                            : "border-border bg-background text-muted-foreground"
                      }`}
                    >
                      {isComplete ? (
                        <Check aria-hidden="true" className="h-4 w-4" />
                      ) : (
                        index + 1
                      )}
                    </span>
                    <span
                      className={`hidden truncate text-xs sm:block ${
                        isCurrent ? "font-semibold text-foreground" : "text-muted-foreground"
                      }`}
                    >
                      {label}
                    </span>
                  </li>
                );
              })}
            </ol>
            {context && (
              <div className="flex shrink-0 items-center gap-2">
                {context.refundHistory.length > 0 && step !== "history" && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => setStep("history")}
                  >
                    History ({context.refundHistory.length})
                  </Button>
                )}
                <Badge variant="outline">
                  Available: {formatCurrency(refundableBalance / 100)}
                </Badge>
              </div>
            )}
          </div>
        </div>

        <div
          aria-busy={isLoading || isPreviewing || isSubmitting}
          className="min-h-0 flex-1 overflow-y-auto px-6 py-5"
        >
          {isLoading && !context ? (
            <div
              role="status"
              className="flex min-h-56 flex-col items-center justify-center gap-3 text-center"
            >
              <Loader2 aria-hidden="true" className="h-6 w-6 animate-spin text-primary" />
              <p className="text-sm text-muted-foreground">
                Loading invoice refund details…
              </p>
            </div>
          ) : loadError && !context ? (
            <div className="flex min-h-56 flex-col items-center justify-center gap-3 text-center">
              <AlertCircle
                aria-hidden="true"
                className="h-8 w-8 text-destructive"
              />
              <div>
                <p className="font-semibold">Refund details are unavailable</p>
                <p role="alert" className="mt-1 max-w-md text-sm text-muted-foreground">
                  {loadError}
                </p>
              </div>
              <Button type="button" variant="outline" onClick={() => void loadContext()}>
                <RefreshCw aria-hidden="true" className="h-4 w-4" />
                Try again
              </Button>
            </div>
          ) : context ? (
            <div className="space-y-5">
              {!context.eligibility.isEligible && (
                <div
                  role="status"
                  className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm"
                >
                  <p className="font-semibold">This invoice is not currently refundable</p>
                  <p className="mt-1 text-muted-foreground">
                    {context.eligibility.message}
                  </p>
                </div>
              )}

              {loadError && (
                <div
                  role="alert"
                  className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-sm"
                >
                  Refund details could not be refreshed: {loadError}
                </div>
              )}

              {actionError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive"
                >
                  <AlertCircle
                    aria-hidden="true"
                    className="mt-0.5 h-4 w-4 shrink-0"
                  />
                  <p>{actionError}</p>
                </div>
              )}

              {step === "scope" && context.eligibility.isEligible && (
                <ScopeSection
                  context={context}
                  eligibleItems={eligibleItems}
                  scope={scope}
                  onScopeChange={updateScope}
                  selectedItems={selectedItems}
                  setSelectedItems={updateSelectedItems}
                  restockItems={restockItems}
                  onToggleRestock={updateRestockItem}
                  customAmount={customAmount}
                  setCustomAmount={updateCustomAmount}
                  amountError={customAmountError}
                  refundMethod={refundMethod}
                  setRefundMethod={updateRefundMethod}
                  reason={reason}
                  setReason={updateReason}
                  refundableBalance={refundableBalance}
                  disabled={isLoading || isPreviewing || isSubmitting}
                />
              )}

              {step === "review" && previewData && (
                <ReviewSection previewData={previewData} scope={scope} />
              )}

              {step === "confirm" && previewData && (
                <ConfirmSection
                  context={context}
                  previewData={previewData}
                  scope={scope}
                  refundMethod={refundMethod}
                  reason={reason}
                />
              )}

              {step === "history" && (
                <RefundHistoryStage
                  refundHistory={context.refundHistory}
                  retryingId={retryingId}
                  settlingId={settlingId}
                  onRetryReversals={handleRetryReversals}
                  onRetrySettlement={handleRetrySettlement}
                />
              )}
            </div>
          ) : null}
        </div>

        <div className="flex shrink-0 items-center justify-between gap-3 border-t bg-background px-6 py-4">
          <Button
            type="button"
            variant="ghost"
            onClick={handleClose}
            disabled={isSubmitting || Boolean(retryingId) || Boolean(settlingId)}
          >
            {isSubmitting || retryingId || settlingId ? "Processing…" : "Close"}
          </Button>

          <div className="flex items-center gap-2">
            {step === "scope" && context?.eligibility.isEligible && (
              <Button
                type="button"
                onClick={() => void handlePreview()}
                disabled={!canPreview || isLoading || isPreviewing || isSubmitting}
              >
                {isPreviewing ? (
                  <>
                    <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
                    Preparing preview…
                  </>
                ) : (
                  <>
                    Preview refund
                    <ArrowRight aria-hidden="true" className="h-4 w-4" />
                  </>
                )}
              </Button>
            )}

            {step === "review" && previewData && (
              <>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setStep("scope")}
                  disabled={isSubmitting}
                >
                  <ArrowLeft aria-hidden="true" className="h-4 w-4" />
                  Edit details
                </Button>
                <Button
                  type="button"
                  onClick={() => setStep("confirm")}
                  disabled={isSubmitting}
                >
                  Continue to confirm
                  <ArrowRight aria-hidden="true" className="h-4 w-4" />
                </Button>
              </>
            )}

            {step === "confirm" && previewData && (
              <>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setStep("review")}
                  disabled={isSubmitting}
                >
                  <ArrowLeft aria-hidden="true" className="h-4 w-4" />
                  Back to preview
                </Button>
                <Button
                  type="button"
                  onClick={() => void handleSubmit()}
                  disabled={isSubmitting}
                >
                  {isSubmitting ? (
                    <>
                      <Loader2
                        aria-hidden="true"
                        className="h-4 w-4 animate-spin"
                      />
                      Recording refund…
                    </>
                  ) : (
                    <>
                      <CheckCircle2 aria-hidden="true" className="h-4 w-4" />
                      Confirm refund
                    </>
                  )}
                </Button>
              </>
            )}

            {step === "history" && (
              <>
                {context?.eligibility.isEligible && refundableBalance > 0 && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={startAnotherRefund}
                    disabled={Boolean(retryingId) || Boolean(settlingId)}
                  >
                    Start another refund
                  </Button>
                )}
                <Button
                  type="button"
                  onClick={handleClose}
                  disabled={Boolean(retryingId) || Boolean(settlingId)}
                >
                  Done
                </Button>
              </>
            )}
          </div>
        </div>
      </div>
    </Dialog>
  );
}
