import type {
  DiscountLevel,
  DiscountType,
  Invoice,
  InvoiceLineItem,
} from "../types/billing.types";

/**
 * Round a currency amount to 2 decimal places using epsilon-safe half-up rounding.
 */
export function roundCurrency(value: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

export interface InvoiceDiscountBreakdown {
  membershipDiscountTotal: number;
  couponDiscountTotal: number;
  lineDiscountsTotal: number;
  invoiceDiscountsTotal: number;
  loyaltyDiscountAmount: number;
  manualUnitemizedDiscount: number;
  effectiveManualInvoiceDiscount: number;
}

/**
 * Computes itemized discount totals for display across Invoice Details,
 * printable receipts, and PDFs. Surfaces any unitemized manual discount
 * embedded in `discountTotal` (e.g., legacy/pre-fix checkout invoices where
 * `invoiceDiscountsTotal` was saved as 0) without double-counting membership,
 * coupon, line, invoice, or loyalty discounts.
 */
export function getInvoiceDiscountBreakdown(
  invoice: Partial<Invoice> & { lines?: InvoiceLineItem[] },
): InvoiceDiscountBreakdown {
  const lineItems = invoice.items || invoice.lines || [];
  const membershipDiscountTotal = roundCurrency(
    lineItems.reduce(
      (sum, item) => sum + (item.membershipDiscountAmount || 0),
      0,
    ),
  );
  const couponDiscountTotal = roundCurrency(
    invoice.coupon?.calculatedDiscountAmount || 0,
  );
  const lineDiscountsTotal = roundCurrency(invoice.lineDiscountsTotal || 0);
  const invoiceDiscountsTotal = roundCurrency(
    invoice.invoiceDiscountsTotal || 0,
  );
  const loyaltyDiscountAmount = roundCurrency(
    invoice.loyaltyDiscountAmount || 0,
  );
  const discountTotal = roundCurrency(invoice.discountTotal || 0);

  const itemizedTotal = roundCurrency(
    membershipDiscountTotal +
      couponDiscountTotal +
      lineDiscountsTotal +
      invoiceDiscountsTotal +
      loyaltyDiscountAmount,
  );
  const manualUnitemizedDiscount = Math.max(
    0,
    roundCurrency(discountTotal - itemizedTotal),
  );
  const effectiveManualInvoiceDiscount = roundCurrency(
    invoiceDiscountsTotal + manualUnitemizedDiscount,
  );

  return {
    membershipDiscountTotal,
    couponDiscountTotal,
    lineDiscountsTotal,
    invoiceDiscountsTotal,
    loyaltyDiscountAmount,
    manualUnitemizedDiscount,
    effectiveManualInvoiceDiscount,
  };
}

export interface LineDiscountBreakdown {
  subscriptionCoveredAmount: number;
  membershipDiscountAmount: number;
  lineDiscountTotal: number;
  allocatedInvoiceDiscount: number;
  otherAllocatedDiscount: number;
  otherAllocatedLabel: string;
  totalLineDiscount: number;
  summaryLabel: string;
}

/**
 * Computes itemized discount totals for a single invoice line item so
 * Service Line Items rows always reconcile `Line Total - Discount = Customer Payable`
 * across membership benefits, Apply Discount dialog entries (line / selected / invoice),
 * loyalty shares, and legacy/pre-fix unitemized manual discounts.
 */
export function getLineDiscountBreakdown(
  item: InvoiceLineItem,
  invoice?: Partial<Invoice> & { lines?: InvoiceLineItem[] },
): LineDiscountBreakdown {
  const lineTotal = roundCurrency(
    item.lineTotal ?? (item.unitPrice || 0) * (item.quantity || 1),
  );
  const subscriptionCoveredAmount = roundCurrency(
    item.subscriptionCoveredAmount || 0,
  );
  const isCovered = isLineSubscriptionCovered(item) || subscriptionCoveredAmount > 0;

  if (isCovered) {
    return {
      subscriptionCoveredAmount: subscriptionCoveredAmount || lineTotal,
      membershipDiscountAmount: 0,
      lineDiscountTotal: 0,
      allocatedInvoiceDiscount: 0,
      otherAllocatedDiscount: 0,
      otherAllocatedLabel: "",
      totalLineDiscount: 0,
      summaryLabel: "100% Waived",
    };
  }

  const membershipDiscountAmount = roundCurrency(
    item.membershipDiscountAmount || 0,
  );
  const appliedLineSum = roundCurrency(
    (item.appliedDiscounts || []).reduce(
      (sum, d) => sum + (d.calculatedDiscount ?? d.amount ?? 0),
      0,
    ),
  );
  const lineDiscountTotal = roundCurrency(
    typeof item.lineDiscountTotal === "number"
      ? item.lineDiscountTotal
      : appliedLineSum,
  );
  const allocatedInvoiceDiscount = roundCurrency(
    item.allocatedInvoiceDiscount || 0,
  );
  const knownDiscountTotal = roundCurrency(
    membershipDiscountAmount + lineDiscountTotal + allocatedInvoiceDiscount,
  );

  const fromDiscountField =
    typeof item.discountAmount === "number"
      ? roundCurrency(item.discountAmount)
      : 0;
  const fromCustomerPayable =
    typeof item.customerPayable === "number"
      ? Math.max(0, roundCurrency(lineTotal - item.customerPayable))
      : 0;

  const totalLineDiscount = Math.max(
    knownDiscountTotal,
    fromDiscountField,
    fromCustomerPayable,
  );
  const otherAllocatedDiscount = Math.max(
    0,
    roundCurrency(totalLineDiscount - knownDiscountTotal),
  );

  const invoiceBreakdown = invoice ? getInvoiceDiscountBreakdown(invoice) : null;
  const hasLoyalty = (invoiceBreakdown?.loyaltyDiscountAmount || 0) > 0;
  const hasUnitemizedManual =
    (invoiceBreakdown?.manualUnitemizedDiscount || 0) > 0;

  const otherAllocatedLabel =
    hasLoyalty && hasUnitemizedManual
      ? "Manual & loyalty share"
      : hasLoyalty
      ? "Loyalty share"
      : hasUnitemizedManual
      ? "Invoice disc. share"
      : "Allocated disc. share";

  let summaryLabel = "";
  const nonMembershipSources = [
    lineDiscountTotal > 0,
    allocatedInvoiceDiscount > 0,
    otherAllocatedDiscount > 0,
  ].filter(Boolean).length;

  if (membershipDiscountAmount > 0 && nonMembershipSources > 0) {
    summaryLabel = "Member + disc.";
  } else if (membershipDiscountAmount > 0) {
    summaryLabel = "Member Benefit";
  } else if (nonMembershipSources > 1) {
    summaryLabel = "Total Discounts";
  } else if (lineDiscountTotal > 0) {
    summaryLabel = "Line Discount";
  } else if (allocatedInvoiceDiscount > 0) {
    summaryLabel = "Invoice disc.";
  } else if (otherAllocatedDiscount > 0) {
    summaryLabel = otherAllocatedLabel;
  }

  return {
    subscriptionCoveredAmount: 0,
    membershipDiscountAmount,
    lineDiscountTotal,
    allocatedInvoiceDiscount,
    otherAllocatedDiscount,
    otherAllocatedLabel,
    totalLineDiscount,
    summaryLabel,
  };
}

/**
 * Returns true if the invoice line is covered/waived by a subscription.
 */
export function isLineSubscriptionCovered(line: InvoiceLineItem): boolean {
  return Boolean(
    line.isCoveredBySubscription ||
      line.isRedeemedViaSubscription ||
      line.appliedSubscriptionId,
  );
}

/**
 * Returns the remaining customer-payable base for an invoice line after all
 * existing deductions (subscription coverage, membership benefits, line discounts,
 * allocated invoice discounts, and allocated loyalty redemption).
 *
 * Never reconstructs a pre-loyalty base when authoritative `customerPayable` is present.
 */
export function getLineRemainingPayable(line: InvoiceLineItem): number {
  if (isLineSubscriptionCovered(line)) {
    return 0;
  }

  if (typeof line.customerPayable === "number" && Number.isFinite(line.customerPayable)) {
    return Math.max(0, roundCurrency(line.customerPayable));
  }

  const lineTotal = roundCurrency(
    line.lineTotal ?? (line.unitPrice || 0) * (line.quantity || 1),
  );
  const subCovered = roundCurrency(line.subscriptionCoveredAmount ?? 0);
  const membershipDisc = roundCurrency(line.membershipDiscountAmount ?? 0);
  const lineDisc = roundCurrency(
    line.lineDiscountTotal ?? line.discountTotal ?? 0,
  );
  const allocatedInvDisc = roundCurrency(line.allocatedInvoiceDiscount ?? 0);

  return Math.max(
    0,
    roundCurrency(
      lineTotal - subCovered - membershipDisc - lineDisc - allocatedInvDisc,
    ),
  );
}

/**
 * Returns invoice lines eligible to receive a new discount (excludes
 * subscription-covered and zero-payable lines).
 */
export function getEligibleDiscountLines(invoice: Invoice | null): InvoiceLineItem[] {
  const items = invoice?.items || invoice?.lines || [];
  return items.filter(
    (item) => !isLineSubscriptionCovered(item) && getLineRemainingPayable(item) > 0,
  );
}

/**
 * Counts excluded lines by category for transparent UX messaging.
 */
export function getExcludedDiscountLineCounts(invoice: Invoice | null): {
  subscriptionCoveredCount: number;
  zeroPayableCount: number;
} {
  const items = invoice?.items || invoice?.lines || [];
  let subscriptionCoveredCount = 0;
  let zeroPayableCount = 0;

  for (const item of items) {
    if (isLineSubscriptionCovered(item)) {
      subscriptionCoveredCount += 1;
    } else if (getLineRemainingPayable(item) <= 0) {
      zeroPayableCount += 1;
    }
  }

  return { subscriptionCoveredCount, zeroPayableCount };
}

/**
 * Mirrors the backend integer-paise proportional allocator, deterministically
 * assigning any rounding remainder to the last eligible line and guaranteeing
 * no allocation exceeds its remaining capacity.
 */
export function allocateAmountProportionallyLastLineRemainder(
  totalAmount: number,
  capacities: number[],
): number[] {
  const totalPaise = Math.max(0, Math.round(Number(totalAmount || 0) * 100));
  const capPaise = capacities.map((cap) =>
    Math.max(0, Math.round(Number(cap || 0) * 100)),
  );
  const totalCapacityPaise = capPaise.reduce((sum, cap) => sum + cap, 0);

  if (totalPaise === 0 || totalCapacityPaise === 0) {
    return capacities.map(() => 0);
  }

  const effectiveTotalPaise = Math.min(totalPaise, totalCapacityPaise);
  const eligibleIndices: number[] = [];
  for (let i = 0; i < capPaise.length; i++) {
    if (capPaise[i] > 0) {
      eligibleIndices.push(i);
    }
  }

  const allocated = new Array<number>(capacities.length).fill(0);
  let remainingPaise = effectiveTotalPaise;

  for (let idx = 0; idx < eligibleIndices.length; idx++) {
    const itemIndex = eligibleIndices[idx];
    const cap = capPaise[itemIndex];
    const isLast = idx === eligibleIndices.length - 1;

    if (isLast) {
      const share = Math.min(remainingPaise, cap);
      allocated[itemIndex] = share;
      remainingPaise -= share;
    } else {
      const rawShare = Math.round(
        (cap / totalCapacityPaise) * effectiveTotalPaise,
      );
      const share = Math.min(remainingPaise, cap, rawShare);
      allocated[itemIndex] = share;
      remainingPaise -= share;
    }
  }

  if (remainingPaise > 0) {
    for (
      let idx = eligibleIndices.length - 1;
      idx >= 0 && remainingPaise > 0;
      idx--
    ) {
      const itemIndex = eligibleIndices[idx];
      const headroom = capPaise[itemIndex] - allocated[itemIndex];
      if (headroom > 0) {
        const extra = Math.min(headroom, remainingPaise);
        allocated[itemIndex] += extra;
        remainingPaise -= extra;
      }
    }
  }

  return allocated.map((paise) => Number((paise / 100).toFixed(2)));
}

export interface DiscountAllocationPreviewItem {
  id: string;
  name: string;
  basePayable: number;
  allocatedDiscount: number;
  finalAmount: number;
}

export interface DiscountPreviewResult {
  totalEligibleAmount: number;
  calculatedDiscountTotal: number;
  allocations: DiscountAllocationPreviewItem[];
  currentPayable: number;
  estimatedNewPayable: number;
  amountPaid: number;
  estimatedNewDue: number;
  isClamped: boolean;
  isExceedingPaidAmount: boolean;
}

/**
 * Pure display-only preview calculator aligned with the backend's authoritative
 * post-benefit discount rules:
 * - `invoice`: Eligible base = current remaining invoice payable (capped by sum of eligible lines)
 * - `selected_lines` / `line`: Eligible base = sum of selected lines' remaining payable balances
 * - Existing membership, subscription, manual, and loyalty benefits are never deducted twice.
 */
export function calculateDiscountPreview(params: {
  invoice: Invoice | null;
  scope: DiscountLevel;
  selectedLineIds: string[];
  discountType: DiscountType;
  enteredValue: number;
}): DiscountPreviewResult | null {
  const { invoice, scope, selectedLineIds, discountType, enteredValue } = params;
  const numericVal = Number(enteredValue);
  if (!invoice || !Number.isFinite(numericVal) || numericVal <= 0) {
    return null;
  }

  const eligibleLines = getEligibleDiscountLines(invoice);
  const targetLines =
    scope === "invoice"
      ? eligibleLines
      : eligibleLines.filter((line) => line.id && selectedLineIds.includes(line.id));

  if (targetLines.length === 0) {
    return null;
  }

  const lineBases = targetLines.map((line) => getLineRemainingPayable(line));
  const sumTargetBases = roundCurrency(
    lineBases.reduce((sum, base) => sum + base, 0),
  );

  const rawInvoicePayable = Math.max(0, roundCurrency(invoice.payableAmount ?? sumTargetBases));
  const currentPayable =
    scope === "invoice" ? Math.min(sumTargetBases, rawInvoicePayable) : rawInvoicePayable;

  // For invoice-level discounts, the authoritative eligible base is the remaining payable amount.
  // For selected-lines discounts, it is strictly the sum of the selected lines' remaining payables.
  const totalEligibleAmount =
    scope === "invoice"
      ? Math.min(sumTargetBases, rawInvoicePayable)
      : sumTargetBases;

  if (totalEligibleAmount <= 0) {
    return null;
  }

  let calculatedDiscountTotal = 0;
  let isClamped = false;
  let allocations: DiscountAllocationPreviewItem[] = [];

  if (discountType === "percentage") {
    const pct = Math.min(100, Math.max(0, numericVal));

    if (scope === "invoice") {
      // Invoice-level percentage applies directly to the eligible payable amount
      // and distributes proportionally across eligible lines with integer-paise precision.
      calculatedDiscountTotal = Math.min(
        totalEligibleAmount,
        roundCurrency((totalEligibleAmount * pct) / 100),
      );
      const allocatedAmounts = allocateAmountProportionallyLastLineRemainder(
        calculatedDiscountTotal,
        lineBases,
      );
      allocations = targetLines.map((line, idx) => {
        const base = lineBases[idx];
        const disc = allocatedAmounts[idx];
        return {
          id: line.id || String(idx),
          name: line.serviceName || line.name || "Service",
          basePayable: base,
          allocatedDiscount: disc,
          finalAmount: Math.max(0, roundCurrency(base - disc)),
        };
      });
    } else {
      // Selected-lines percentage applies independently per selected eligible line
      allocations = targetLines.map((line, idx) => {
        const base = lineBases[idx];
        const disc = Math.min(base, roundCurrency((base * pct) / 100));
        calculatedDiscountTotal = roundCurrency(calculatedDiscountTotal + disc);
        return {
          id: line.id || String(idx),
          name: line.serviceName || line.name || "Service",
          basePayable: base,
          allocatedDiscount: disc,
          finalAmount: Math.max(0, roundCurrency(base - disc)),
        };
      });
    }
  } else {
    const requestedFixed = roundCurrency(numericVal);
    isClamped = requestedFixed > totalEligibleAmount;
    const totalDiscountToAllocate = Math.min(totalEligibleAmount, requestedFixed);
    calculatedDiscountTotal = totalDiscountToAllocate;

    const allocatedAmounts = allocateAmountProportionallyLastLineRemainder(
      totalDiscountToAllocate,
      lineBases,
    );
    allocations = targetLines.map((line, idx) => {
      const base = lineBases[idx];
      const disc = allocatedAmounts[idx];
      return {
        id: line.id || String(idx),
        name: line.serviceName || line.name || "Service",
        basePayable: base,
        allocatedDiscount: disc,
        finalAmount: Math.max(0, roundCurrency(base - disc)),
      };
    });
  }

  const amountPaid = Math.max(0, roundCurrency(invoice.amountPaid ?? 0));
  const estimatedNewPayable = Math.max(
    0,
    roundCurrency(currentPayable - calculatedDiscountTotal),
  );
  const estimatedNewDue = Math.max(0, roundCurrency(estimatedNewPayable - amountPaid));
  const isExceedingPaidAmount = estimatedNewPayable < amountPaid;

  return {
    totalEligibleAmount,
    calculatedDiscountTotal,
    allocations,
    currentPayable,
    estimatedNewPayable,
    amountPaid,
    estimatedNewDue,
    isClamped,
    isExceedingPaidAmount,
  };
}
