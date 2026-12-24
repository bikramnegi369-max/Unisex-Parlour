"use client";

import { AlertTriangle, Info, ReceiptText } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { formatCurrency } from "@/lib/formatters";
import type { RefundPreviewResponse } from "../api/billing.api";
import type { RefundScope } from "../types/billing.types";

interface ReviewSectionProps {
  previewData: RefundPreviewResponse;
  scope: RefundScope;
}

const SCOPE_LABELS: Record<RefundScope, string> = {
  full: "Full invoice",
  items: "Selected items",
  amount: "Financial-only",
};

export function ReviewSection({ previewData, scope }: ReviewSectionProps) {
  return (
    <div className="space-y-5">
      <section
        aria-labelledby="refund-preview-heading"
        className="rounded-xl border bg-card p-4 sm:p-5"
      >
        <div className="flex items-start gap-3">
          <span className="rounded-lg bg-primary/10 p-2 text-primary">
            <ReceiptText aria-hidden="true" className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 id="refund-preview-heading" className="text-base font-semibold">
                  Refund Preview
                </h3>
                <p className="mt-1 text-xs text-muted-foreground">
                  Review the server-calculated amount and invoice impact.
                </p>
              </div>
              <Badge variant="outline">{SCOPE_LABELS[scope]}</Badge>
            </div>

            <div className="mt-5 grid gap-4 border-t pt-4 sm:grid-cols-2">
              <div>
                <p className="text-xs text-muted-foreground">Refund amount</p>
                <p className="mt-1 text-2xl font-bold tracking-tight text-primary">
                  {formatCurrency(previewData.totalRefundAmountPaise / 100)}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">
                  Remaining refundable after this
                </p>
                <p className="mt-1 text-lg font-semibold">
                  {formatCurrency(
                    previewData.remainingRefundableBalancePaise / 100,
                  )}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {previewData.allocations.length > 0 && (
        <section
          aria-labelledby="refund-allocation-heading"
          className="rounded-xl border bg-card p-4"
        >
          <div className="flex items-center justify-between gap-3">
            <div>
              <h4 id="refund-allocation-heading" className="text-sm font-semibold">
                Item breakdown
              </h4>
              <p className="mt-1 text-xs text-muted-foreground">
                Refund allocation by invoice line
              </p>
            </div>
            <Badge variant="outline">{previewData.allocations.length}</Badge>
          </div>
          <ul className="mt-3 divide-y">
            {previewData.allocations.map((allocation) => (
              <li
                key={allocation.lineId}
                className="flex items-center justify-between gap-4 py-3 text-sm"
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium">
                    {allocation.name}
                  </span>
                  <span className="text-xs capitalize text-muted-foreground">
                    {allocation.lineType} · quantity {allocation.quantity}
                  </span>
                </span>
                <span className="shrink-0 font-semibold">
                  {formatCurrency(allocation.allocatedAmountPaise / 100)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {previewData.benefitAccounting &&
        previewData.benefitAccounting.length > 0 && (
          <section
            aria-labelledby="refund-benefit-accounting-heading"
            className="rounded-xl border bg-card p-4"
          >
            <div>
              <h4
                id="refund-benefit-accounting-heading"
                className="text-sm font-semibold"
              >
                Subscription / Membership balance (before this refund)
              </h4>
              <p className="mt-1 text-xs text-muted-foreground">
                Current ledger snapshot for linked benefit plans only. Does not
                include standalone services or retail products.
              </p>
            </div>
            <ul className="mt-3 space-y-3">
              {previewData.benefitAccounting.map((benefit) => (
                <li
                  key={`${benefit.lineId}-${benefit.name}`}
                  className="rounded-lg border bg-muted/20 p-3"
                >
                  <p className="text-sm font-medium">{benefit.name}</p>
                  <div className="mt-2 grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                    <div>
                      <p className="text-muted-foreground">Paid</p>
                      <p className="mt-0.5 font-semibold">
                        {formatCurrency(benefit.originalNetPaidPaise / 100)}
                      </p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Consumed</p>
                      <p className="mt-0.5 font-semibold">
                        {formatCurrency(benefit.lifetimeConsumedPaise / 100)}
                      </p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Prior / Pending</p>
                      <p className="mt-0.5 font-semibold">
                        {formatCurrency(
                          (benefit.previouslySettledRefundsPaise +
                            benefit.pendingRefundReservationsPaise) /
                            100,
                        )}
                      </p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Remaining</p>
                      <p className="mt-0.5 font-semibold text-primary">
                        {formatCurrency(benefit.remainingRefundablePaise / 100)}
                      </p>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}

      {!previewData.benefitAccounting?.length &&
        previewData.customerExplanation && (
          <p className="rounded-lg border border-sky-500/30 bg-sky-500/5 p-3 text-sm leading-relaxed text-sky-950 dark:text-sky-100">
            {previewData.customerExplanation}
          </p>
        )}

      {previewData.consequences.length > 0 && (
        <section
          aria-labelledby="refund-consequences-heading"
          className="rounded-xl border border-sky-500/30 bg-sky-500/5 p-4"
        >
          <div className="flex items-start gap-3">
            <Info
              aria-hidden="true"
              className="mt-0.5 h-4 w-4 shrink-0 text-sky-700 dark:text-sky-300"
            />
            <div>
              <h4 id="refund-consequences-heading" className="text-sm font-semibold">
                What this refund changes
              </h4>
              <ul className="mt-2 list-disc space-y-1 pl-4 text-sm leading-relaxed text-muted-foreground">
                {previewData.consequences.map((consequence, index) => (
                  <li key={`${index}-${consequence}`}>{consequence}</li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      )}

      {(previewData.warnings.length > 0 ||
        previewData.reconciliationRequired) && (
        <section
          role="alert"
          className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle
              aria-hidden="true"
              className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300"
            />
            <div>
              <h4 className="text-sm font-semibold">Please review before continuing</h4>
              <ul className="mt-2 list-disc space-y-1 pl-4 text-sm leading-relaxed text-amber-950 dark:text-amber-100">
                {previewData.warnings.map((warning, index) => (
                  <li key={`${index}-${warning}`}>{warning}</li>
                ))}
                {previewData.reconciliationRequired &&
                  previewData.reconciliationReasons?.map((reason, index) => (
                    <li key={`reconciliation-${index}-${reason}`}>{reason}</li>
                  ))}
              </ul>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
