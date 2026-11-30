"use client";

import { Input } from "@/components/ui/input";
import { formatCurrency } from "@/lib/formatters";

interface CustomAmountCardProps {
  customAmount: string;
  setCustomAmount: (value: string) => void;
  refundableBalance: number;
  amountError?: string;
  disabled?: boolean;
}

export function CustomAmountCard({
  customAmount,
  setCustomAmount,
  refundableBalance,
  amountError,
  disabled = false,
}: CustomAmountCardProps) {
  const maxAmount = (refundableBalance / 100).toFixed(2);

  return (
    <section
      aria-labelledby="custom-refund-heading"
      className="space-y-3 rounded-xl border bg-card p-4"
    >
      <div>
        <h3 id="custom-refund-heading" className="text-sm font-semibold">
          Financial-only refund amount
        </h3>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
          Records a monetary refund without changing item entitlements,
          memberships, subscriptions, or inventory.
        </p>
      </div>

      <div className="max-w-sm space-y-2">
        <label htmlFor="custom-refund-amount" className="text-sm font-medium">
          Amount (₹)
        </label>
        <Input
          id="custom-refund-amount"
          type="number"
          inputMode="decimal"
          min="0.01"
          max={maxAmount}
          step="0.01"
          value={customAmount}
          onChange={(event) => setCustomAmount(event.target.value)}
          placeholder="0.00"
          disabled={disabled}
          aria-describedby="custom-refund-help"
          aria-invalid={Boolean(amountError)}
        />
        <p
          id="custom-refund-help"
          className={`text-xs ${
            amountError ? "text-destructive" : "text-muted-foreground"
          }`}
        >
          {amountError ||
            `Enter an amount between ₹0.01 and ${formatCurrency(refundableBalance / 100)}.`}
        </p>
      </div>
    </section>
  );
}
