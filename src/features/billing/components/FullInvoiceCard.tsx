"use client";

import { Badge } from "@/components/ui/badge";
import { formatCurrency } from "@/lib/formatters";
import type { RefundContextResponse } from "../api/billing.api";

interface FullInvoiceCardProps {
  eligibleItems: RefundContextResponse["refundableItems"];
  refundableBalance: number;
  context: RefundContextResponse;
  restockItems: Record<string, boolean>;
  onToggleRestock: (lineId: string, checked: boolean) => void;
  disabled?: boolean;
}

export function FullInvoiceCard({
  eligibleItems,
  refundableBalance,
  context,
  restockItems,
  onToggleRestock,
  disabled = false,
}: FullInvoiceCardProps) {
  const amountForAllItems = eligibleItems.reduce(
    (sum, item) => sum + item.maxRefundablePaise,
    0,
  );

  return (
    <section
      aria-label="Full invoice refund summary"
      className="space-y-4 rounded-xl border bg-card p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold">Eligible invoice items</h3>
          <p className="mt-1 text-xs text-muted-foreground">
            Eligible lines will be refunded in full at their remaining quantities.
          </p>
        </div>
        <Badge variant="outline">
          {eligibleItems.length} {eligibleItems.length === 1 ? "item" : "items"}
        </Badge>
      </div>

      {eligibleItems.length > 0 ? (
        <ul className="divide-y rounded-lg border">
          {eligibleItems.map((item) => (
            <li
              key={item.lineId}
              className="space-y-2 px-3 py-2.5 text-sm"
            >
              <div className="flex items-center justify-between gap-4">
                <span className="min-w-0">
                  <span className="block truncate font-medium">{item.name}</span>
                  <span className="text-xs capitalize text-muted-foreground">
                    {item.lineType} · {item.remainingQuantity} remaining
                  </span>
                </span>
                <span className="shrink-0 font-medium">
                  {formatCurrency(item.maxRefundablePaise / 100)}
                </span>
              </div>
              {item.lineType === "product" && (
                <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
                  <input
                    type="checkbox"
                    checked={Boolean(restockItems[item.lineId])}
                    disabled={disabled}
                    onChange={(event) =>
                      onToggleRestock(item.lineId, event.target.checked)
                    }
                    className="h-3.5 w-3.5 rounded border-border accent-primary"
                  />
                  <span>
                    Accept physical restock into branch inventory (only if
                    returned unopened/sellable)
                  </span>
                </label>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-lg bg-muted/50 p-4 text-center text-sm text-muted-foreground">
          There are no eligible invoice items to refund.
        </p>
      )}

      <div className="grid grid-cols-2 gap-3 border-t pt-4 text-sm sm:grid-cols-3">
        <div>
          <p className="text-xs text-muted-foreground">Refund for eligible items</p>
          <p className="mt-1 font-semibold">
            {formatCurrency(amountForAllItems / 100)}
          </p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">Previously refunded</p>
          <p className="mt-1 font-semibold">
            {formatCurrency(context.summary.completedRefundsPaise / 100)}
          </p>
        </div>
        <div className="col-span-2 sm:col-span-1">
          <p className="text-xs text-muted-foreground">Invoice balance available</p>
          <p className="mt-1 font-semibold">
            {formatCurrency(refundableBalance / 100)}
          </p>
        </div>
      </div>

      {eligibleItems.some((item) =>
        ["membership", "subscription"].includes(item.lineType),
      ) && (
        <p className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-xs leading-relaxed text-amber-900 dark:text-amber-200">
          Refunding linked memberships or subscriptions may reverse their
          remaining entitlements. Review the impact before confirming.
        </p>
      )}
    </section>
  );
}
