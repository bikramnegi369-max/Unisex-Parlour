"use client";

import type { Dispatch, SetStateAction } from "react";
import {
  Banknote,
  Check,
  CreditCard,
  Ellipsis,
  QrCode,
  ReceiptText,
  RotateCcw,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { RefundContextResponse } from "../api/billing.api";
import type { PaymentMethod, RefundScope } from "../types/billing.types";
import { CustomAmountCard } from "./CustomAmountCard";
import { FullInvoiceCard } from "./FullInvoiceCard";
import { ItemSelectionCard } from "./ItemSelectionCard";

interface ScopeSectionProps {
  context: RefundContextResponse;
  eligibleItems: RefundContextResponse["refundableItems"];
  scope: RefundScope;
  onScopeChange: (scope: RefundScope) => void;
  selectedItems: Record<string, number>;
  setSelectedItems: Dispatch<SetStateAction<Record<string, number>>>;
  restockItems: Record<string, boolean>;
  onToggleRestock: (lineId: string, checked: boolean) => void;
  customAmount: string;
  setCustomAmount: (value: string) => void;
  amountError?: string;
  refundMethod: PaymentMethod;
  setRefundMethod: (method: PaymentMethod) => void;
  reason: string;
  setReason: (value: string) => void;
  refundableBalance: number;
  disabled?: boolean;
}

const REFUND_SCOPES: Array<{
  id: RefundScope;
  label: string;
  description: string;
  icon: LucideIcon;
}> = [
  {
    id: "full",
    label: "Full invoice",
    description:
      "Refund every eligible line and apply any linked entitlement reversals.",
    icon: ReceiptText,
  },
  {
    id: "items",
    label: "Selected items",
    description: "Choose specific lines and quantities to refund.",
    icon: RotateCcw,
  },
  {
    id: "amount",
    label: "Financial-only",
    description:
      "Record a custom amount without changing item or service entitlements.",
    icon: Wallet,
  },
];

const PAYMENT_METHODS: Array<{
  value: PaymentMethod;
  label: string;
  icon: LucideIcon;
}> = [
  { value: "cash", label: "Cash", icon: Banknote },
  { value: "card", label: "Card", icon: CreditCard },
  { value: "upi", label: "UPI", icon: QrCode },
  { value: "other", label: "Other", icon: Ellipsis },
];

export function ScopeSection({
  context,
  eligibleItems,
  scope,
  onScopeChange,
  selectedItems,
  setSelectedItems,
  restockItems,
  onToggleRestock,
  customAmount,
  setCustomAmount,
  amountError,
  refundMethod,
  setRefundMethod,
  reason,
  setReason,
  refundableBalance,
  disabled = false,
}: ScopeSectionProps) {
  const reconciliationItems = context.refundableItems.filter(
    (item) =>
      item.benefitSummary?.reconciliationRequired ||
      item.ineligibilityReason === "RECONCILIATION_REQUIRED",
  );

  return (
    <div className="space-y-6">
      {context.reconciliationRequired && (
        <section
          aria-label="Refund reconciliation required"
          className="space-y-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm"
          role="status"
        >
          <div>
            <p className="font-semibold">Some invoice items need reconciliation</p>
            <p className="mt-1 text-muted-foreground">
              Item-linked refunds are unavailable until these records are
              reconciled. You can continue with a financial-only refund; it
              won’t change linked memberships or entitlements.
            </p>
          </div>
          {reconciliationItems.length > 0 && (
            <ul className="space-y-2 rounded-lg border border-amber-500/30 bg-background/60 p-3">
              {reconciliationItems.map((item) => (
                <li key={item.lineId}>
                  <p className="font-medium">{item.name}</p>
                  {(item.benefitSummary?.reconciliationReasons ?? []).map(
                    (reason) => (
                      <p
                        key={reason}
                        className="mt-1 text-xs text-muted-foreground"
                      >
                        {reason}
                      </p>
                    ),
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <section aria-labelledby="refund-scope-heading" className="space-y-3">
        <div>
          <h3 id="refund-scope-heading" className="text-sm font-semibold">
            What would you like to refund?
          </h3>
          <p className="mt-1 text-xs text-muted-foreground">
            Choose how this refund should affect the invoice and its linked items.
          </p>
        </div>

        <div className="grid gap-3 md:grid-cols-3">
          {REFUND_SCOPES.map(({ id, label, description, icon: Icon }) => {
            const isSelected = scope === id;

            return (
              <button
                key={id}
                type="button"
                aria-pressed={isSelected}
                disabled={disabled}
                onClick={() => onScopeChange(id)}
                className={`group relative flex min-h-32 flex-col items-start gap-3 rounded-xl border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 ${
                  isSelected
                    ? "border-primary bg-primary/5 shadow-sm"
                    : "border-border bg-card hover:border-primary/40 hover:bg-muted/40"
                }`}
              >
                <span className="flex w-full items-center justify-between">
                  <Icon
                    aria-hidden="true"
                    className={`h-5 w-5 ${
                      isSelected ? "text-primary" : "text-muted-foreground"
                    }`}
                  />
                  <span
                    className={`flex h-5 w-5 items-center justify-center rounded-full border ${
                      isSelected
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border text-transparent"
                    }`}
                  >
                    {isSelected && <Check aria-hidden="true" className="h-3 w-3" />}
                  </span>
                </span>
                <span>
                  <span className="block text-sm font-semibold">{label}</span>
                  <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">
                    {description}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {scope === "full" && (
        <FullInvoiceCard
          eligibleItems={eligibleItems}
          refundableBalance={refundableBalance}
          context={context}
          restockItems={restockItems}
          onToggleRestock={onToggleRestock}
          disabled={disabled}
        />
      )}

      {scope === "items" && (
        <ItemSelectionCard
          eligibleItems={eligibleItems}
          selectedItems={selectedItems}
          setSelectedItems={setSelectedItems}
          restockItems={restockItems}
          onToggleRestock={onToggleRestock}
          refundableBalance={refundableBalance}
          disabled={disabled}
        />
      )}

      {scope === "amount" && (
        <CustomAmountCard
          customAmount={customAmount}
          setCustomAmount={setCustomAmount}
          amountError={amountError}
          refundableBalance={refundableBalance}
          disabled={disabled}
        />
      )}

      <section aria-labelledby="refund-details-heading" className="space-y-5">
        <div>
          <h3 id="refund-details-heading" className="text-sm font-semibold">
            Refund details
          </h3>
          <p className="mt-1 text-xs text-muted-foreground">
            These details are saved to the refund record for your audit trail.
          </p>
        </div>

        <fieldset disabled={disabled} className="space-y-2">
          <legend className="mb-2 text-sm font-medium">Refund method</legend>
          <div
            role="group"
            aria-label="Refund method"
            className="grid grid-cols-2 gap-2 sm:grid-cols-4"
          >
            {PAYMENT_METHODS.filter((method) =>
              context.supportedRefundMethods.includes(method.value),
            ).map(({ value, label, icon: Icon }) => {
              const isSelected = refundMethod === value;

              return (
                <Button
                  key={value}
                  type="button"
                  variant={isSelected ? "secondary" : "outline"}
                  aria-pressed={isSelected}
                  onClick={() => setRefundMethod(value)}
                  className={`h-10 justify-start ${
                    isSelected ? "border-primary/40 ring-1 ring-primary/20" : ""
                  }`}
                >
                  <Icon aria-hidden="true" className="h-4 w-4" />
                  {label}
                </Button>
              );
            })}
          </div>
          {context.supportedRefundMethods.length === 0 && (
            <p role="alert" className="text-xs text-destructive">
              No refund methods are currently available for this invoice.
            </p>
          )}
        </fieldset>

        <div className="space-y-2">
          <label htmlFor="refund-reason" className="text-sm font-medium">
            Reason for refund <span className="text-destructive">*</span>
          </label>
          <Textarea
            id="refund-reason"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder="Describe why this refund is being issued"
            maxLength={500}
            rows={3}
            disabled={disabled}
            aria-describedby="refund-reason-help"
          />
          <div className="flex justify-between gap-4 text-xs text-muted-foreground">
            <p id="refund-reason-help">
              Enter at least 3 characters. This will appear in the refund history.
            </p>
            <span aria-live="polite" className="shrink-0">
              {reason.length}/500
            </span>
          </div>
        </div>
      </section>
    </div>
  );
}
