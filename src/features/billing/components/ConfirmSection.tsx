"use client";

import {
  AlertTriangle,
  Banknote,
  CreditCard,
  QrCode,
  type LucideIcon,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { formatCurrency } from "@/lib/formatters";
import type {
  RefundContextResponse,
  RefundPreviewResponse,
} from "../api/billing.api";
import type { PaymentMethod, RefundScope } from "../types/billing.types";

interface ConfirmSectionProps {
  context: RefundContextResponse;
  previewData: RefundPreviewResponse;
  scope: RefundScope;
  refundMethod: PaymentMethod;
  reason: string;
}

const SCOPE_LABELS: Record<RefundScope, string> = {
  full: "Full invoice",
  items: "Selected items",
  amount: "Financial-only",
};

const METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: "Cash",
  card: "Card",
  upi: "UPI",
  other: "Other",
};

const METHOD_ICONS: Record<PaymentMethod, LucideIcon> = {
  cash: Banknote,
  card: CreditCard,
  upi: QrCode,
  other: CreditCard,
};

export function ConfirmSection({
  context,
  previewData,
  scope,
  refundMethod,
  reason,
}: ConfirmSectionProps) {
  const MethodIcon = METHOD_ICONS[refundMethod];

  return (
    <div className="space-y-5">
      <section
        aria-labelledby="confirm-refund-heading"
        className="rounded-xl border bg-card p-4 sm:p-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 id="confirm-refund-heading" className="text-base font-semibold">
              Confirm refund details
            </h3>
            <p className="mt-1 text-xs text-muted-foreground">
              Check the final record before submitting.
            </p>
          </div>
          <Badge variant="outline">{SCOPE_LABELS[scope]}</Badge>
        </div>

        <dl className="mt-4 divide-y border-y">
          <div className="flex items-center justify-between gap-4 py-3 text-sm">
            <dt className="text-muted-foreground">Invoice</dt>
            <dd className="font-medium">{context.invoiceNumber}</dd>
          </div>
          <div className="flex items-center justify-between gap-4 py-3 text-sm">
            <dt className="text-muted-foreground">Refund amount</dt>
            <dd className="text-base font-bold text-primary">
              {formatCurrency(previewData.totalRefundAmountPaise / 100)}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-4 py-3 text-sm">
            <dt className="text-muted-foreground">Refund method</dt>
            <dd className="inline-flex items-center gap-2 font-medium">
              <MethodIcon aria-hidden="true" className="h-4 w-4" />
              {METHOD_LABELS[refundMethod]}
            </dd>
          </div>
          <div className="flex items-start justify-between gap-4 py-3 text-sm">
            <dt className="shrink-0 text-muted-foreground">Reason</dt>
            <dd className="max-w-[70%] whitespace-pre-wrap text-right font-medium">
              {reason}
            </dd>
          </div>
        </dl>
      </section>

      <div
        role="alert"
        className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4"
      >
        <div className="flex items-start gap-3">
          <AlertTriangle
            aria-hidden="true"
            className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300"
          />
          <div className="space-y-1">
            <p className="text-sm font-semibold">This action cannot be undone here</p>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Confirm that the customer has received this refund using the
              selected method. Submitting records the refund and applies the
              linked changes described in the preview; it does not initiate a
              card or UPI provider transfer.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
