"use client";

import { AlertTriangle, RefreshCw, RotateCcw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatCurrency } from "@/lib/formatters";
import type { RefundContextResponse } from "../../api/billing.api";

type RefundHistoryEntry = RefundContextResponse["refundHistory"][number];

interface RefundHistoryStageProps {
  refundHistory: RefundContextResponse["refundHistory"];
  retryingId: string | null;
  settlingId: string | null;
  onRetryReversals: (refundCaseId: string) => void;
  onRetrySettlement: (refundCaseId: string) => void;
}

const statusVariant = (
  status: string,
): "success" | "warning" | "destructive" | "muted" => {
  if (["completed", "settled"].includes(status)) return "success";
  if (["pending", "processing"].includes(status)) return "warning";
  if (["failed", "cancelled"].includes(status)) return "destructive";
  return "muted";
};

const formatDate = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Date unavailable"
    : date.toLocaleString();
};

const canRetryReversals = (refund: RefundHistoryEntry) =>
  refund.refundMode === "item_linked" &&
  refund.paymentSettlementStatus === "settled" &&
  Object.values(refund.domainReversals ?? {}).some((reversal) =>
    ["failed", "pending"].includes(reversal.status),
  );

export function RefundHistoryStage({
  refundHistory,
  retryingId,
  settlingId,
  onRetryReversals,
  onRetrySettlement,
}: RefundHistoryStageProps) {
  if (refundHistory.length === 0) {
    return (
      <div className="rounded-xl border border-dashed p-8 text-center">
        <RotateCcw
          aria-hidden="true"
          className="mx-auto h-8 w-8 text-muted-foreground"
        />
        <h3 className="mt-3 text-sm font-semibold">No refund history yet</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          Refunds recorded for this invoice will appear here.
        </p>
      </div>
    );
  }

  return (
    <section aria-labelledby="refund-history-heading" className="space-y-4">
      <div>
        <h3 id="refund-history-heading" className="text-base font-semibold">
          Refund history
        </h3>
        <p className="mt-1 text-sm text-muted-foreground">
          Review prior refunds and the status of their linked reversals.
        </p>
      </div>

      <ol className="space-y-3">
        {refundHistory.map((refund) => {
          const amountPaise =
            refund.settledAmountPaise || refund.requestedAmountPaise;
          const reversals = Object.entries(refund.domainReversals ?? {});
          const canRetry = canRetryReversals(refund);
          const isRetrying = retryingId === refund.id || retryingId === refund._id;
          const canSettle =
            refund.paymentSettlementStatus === "pending" &&
            refund.pendingAmountPaise > 0;
          const isSettling = settlingId === refund.id || settlingId === refund._id;

          return (
            <li
              key={refund.id || refund._id}
              className="space-y-3 rounded-xl border bg-card p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-semibold">{refund.refundNumber}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {formatDate(refund.createdAt)}
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-semibold">
                    {formatCurrency(amountPaise / 100)}
                  </p>
                  <Badge
                    variant={statusVariant(refund.paymentSettlementStatus)}
                    className="mt-1 capitalize"
                  >
                    {refund.paymentSettlementStatus.replaceAll("_", " ")}
                  </Badge>
                </div>
              </div>

              <dl className="grid gap-2 border-t pt-3 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-xs text-muted-foreground">Refund type</dt>
                  <dd className="mt-0.5 font-medium capitalize">
                    {refund.refundMode.replaceAll("_", " ")}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Method</dt>
                  <dd className="mt-0.5 font-medium capitalize">
                    {refund.refundMethod}
                  </dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-xs text-muted-foreground">Reason</dt>
                  <dd className="mt-0.5 whitespace-pre-wrap">{refund.reason}</dd>
                </div>
              </dl>

              {reversals.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 border-t pt-3">
                  <span className="text-xs font-medium text-muted-foreground">
                    Linked updates
                  </span>
                  {reversals.map(([domain, reversal]) => (
                    <Badge
                      key={domain}
                      variant={statusVariant(reversal.status)}
                      className="capitalize"
                    >
                      {domain}: {reversal.status.replaceAll("_", " ")}
                    </Badge>
                  ))}
                </div>
              )}

              {canSettle && (
                <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-3">
                  <p className="inline-flex items-center gap-2 text-xs text-amber-800 dark:text-amber-200">
                    <AlertTriangle aria-hidden="true" className="h-4 w-4" />
                    Only record settlement after the refund has been returned to the customer.
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isSettling}
                    onClick={() => onRetrySettlement(refund.id || refund._id)}
                  >
                    {isSettling ? (
                      <RefreshCw
                        aria-hidden="true"
                        className="h-4 w-4 animate-spin"
                      />
                    ) : (
                      <RefreshCw aria-hidden="true" className="h-4 w-4" />
                    )}
                    Record settlement
                  </Button>
                </div>
              )}

              {canRetry && (
                <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-3">
                  <p className="inline-flex items-center gap-2 text-xs text-amber-800 dark:text-amber-200">
                    <AlertTriangle aria-hidden="true" className="h-4 w-4" />
                    Some linked updates need attention.
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isRetrying}
                    onClick={() => onRetryReversals(refund.id || refund._id)}
                  >
                    {isRetrying ? (
                      <RefreshCw
                        aria-hidden="true"
                        className="h-4 w-4 animate-spin"
                      />
                    ) : (
                      <RefreshCw aria-hidden="true" className="h-4 w-4" />
                    )}
                    Retry updates
                  </Button>
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
