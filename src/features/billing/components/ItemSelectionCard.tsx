"use client";

import type { Dispatch, SetStateAction } from "react";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { formatCurrency } from "@/lib/formatters";
import type { RefundContextResponse } from "../api/billing.api";

interface ItemSelectionCardProps {
  eligibleItems: RefundContextResponse["refundableItems"];
  selectedItems: Record<string, number>;
  setSelectedItems: Dispatch<SetStateAction<Record<string, number>>>;
  restockItems: Record<string, boolean>;
  onToggleRestock: (lineId: string, checked: boolean) => void;
  refundableBalance: number;
  disabled?: boolean;
}

export function ItemSelectionCard({
  eligibleItems,
  selectedItems,
  setSelectedItems,
  restockItems,
  onToggleRestock,
  refundableBalance,
  disabled = false,
}: ItemSelectionCardProps) {
  const selectedCount = Object.values(selectedItems).filter(
    (quantity) => quantity > 0,
  ).length;

  const selectedAmountPaise = eligibleItems.reduce((sum, item) => {
    const quantity = Math.min(
      selectedItems[item.lineId] ?? 0,
      item.remainingQuantity,
    );
    if (quantity <= 0 || item.remainingQuantity <= 0) return sum;
    return (
      sum +
      Math.round(
        (item.maxRefundablePaise * quantity) / item.remainingQuantity,
      )
    );
  }, 0);

  const updateQuantity = (lineId: string, value: string, max: number) => {
    const quantity = value === "" ? 0 : Math.trunc(Number(value));
    const nextQuantity = Number.isFinite(quantity)
      ? Math.min(max, Math.max(0, quantity))
      : 0;

    setSelectedItems((current) => {
      if (nextQuantity === 0) {
        const nextItems = { ...current };
        delete nextItems[lineId];
        return nextItems;
      }
      return { ...current, [lineId]: nextQuantity };
    });
  };

  return (
    <section
      aria-labelledby="refund-items-heading"
      className="space-y-4 rounded-xl border bg-card p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 id="refund-items-heading" className="text-sm font-semibold">
            Select items and quantities
          </h3>
          <p className="mt-1 text-xs text-muted-foreground">
            Only unrefunded, eligible quantities can be selected.
          </p>
        </div>
        <Badge variant={selectedCount > 0 ? "secondary" : "outline"}>
          {selectedCount} of {eligibleItems.length} selected
        </Badge>
      </div>

      {eligibleItems.length > 0 ? (
        <ul className="max-h-64 space-y-2 overflow-y-auto pr-1">
          {eligibleItems.map((item) => {
            const quantity = selectedItems[item.lineId] ?? 0;
            const selectedLineAmount =
              item.remainingQuantity > 0
                ? Math.round(
                    (item.maxRefundablePaise * quantity) /
                      item.remainingQuantity,
                  )
                : 0;

            return (
              <li
                key={item.lineId}
                className="space-y-2 rounded-lg border p-3"
              >
                <div className="flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{item.name}</p>
                    <p className="mt-1 text-xs capitalize text-muted-foreground">
                      {item.lineType} · {item.remainingQuantity} remaining ·{" "}
                      {formatCurrency(item.maxRefundablePaise / 100)} maximum
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <label
                      htmlFor={`refund-quantity-${item.lineId}`}
                      className="sr-only"
                    >
                      Quantity to refund for {item.name}
                    </label>
                    <Input
                      id={`refund-quantity-${item.lineId}`}
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={item.remainingQuantity}
                      step={1}
                      value={quantity}
                      disabled={disabled}
                      onChange={(event) =>
                        updateQuantity(
                          item.lineId,
                          event.target.value,
                          item.remainingQuantity,
                        )
                      }
                      className="h-9 w-20 text-right"
                    />
                    <span className="w-24 text-right text-xs font-medium">
                      {formatCurrency(selectedLineAmount / 100)}
                    </span>
                  </div>
                </div>
                {item.lineType === "product" && quantity > 0 && (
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
            );
          })}
        </ul>
      ) : (
        <p className="rounded-lg bg-muted/50 p-4 text-center text-sm text-muted-foreground">
          There are no eligible invoice items to refund.
        </p>
      )}

      <div className="grid grid-cols-2 gap-3 border-t pt-4 text-sm">
        <div>
          <p className="text-xs text-muted-foreground">Selected refund</p>
          <p className="mt-1 font-semibold">
            {formatCurrency(selectedAmountPaise / 100)}
          </p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">Balance after selection</p>
          <p className="mt-1 font-semibold">
            {formatCurrency(
              Math.max(refundableBalance - selectedAmountPaise, 0) / 100,
            )}
          </p>
        </div>
      </div>

      {selectedCount > 0 && (
        <p className="text-xs leading-relaxed text-muted-foreground">
          Linked benefits, inventory, and related records may be reversed for
          selected lines. The exact impact appears in the preview.
        </p>
      )}
    </section>
  );
}
