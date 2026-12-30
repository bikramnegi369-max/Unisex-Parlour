import { describe, it, expect } from "vitest";
import {
  allocateAmountProportionallyLastLineRemainder,
  calculateDiscountPreview,
  getEligibleDiscountLines,
  getExcludedDiscountLineCounts,
  getInvoiceDiscountBreakdown,
  getLineDiscountBreakdown,
  getLineRemainingPayable,
} from "../utils/discountCalculation";
import { normalizeInvoice } from "../api/billing.api";
import type { Invoice } from "../types/billing.types";

function makeInvoice(overrides: Partial<Invoice> = {}): Invoice {
  return {
    id: "inv-1",
    invoiceNumber: "INV-2026-001",
    organizationId: "org-1",
    branchId: "branch-1",
    customerId: "cust-1",
    appointmentId: "apt-1",
    status: "draft",
    paymentStatus: "unpaid",
    subtotal: 1200,
    discountTotal: 400,
    loyaltyDiscountAmount: 200,
    grossPayable: 800,
    subscriptionCoveredAmount: 0,
    payableAmount: 800,
    amountPaid: 0,
    amountDue: 800,
    items: [
      {
        id: "line-1",
        serviceName: "Haircut",
        unitPrice: 600,
        quantity: 1,
        lineTotal: 600,
        membershipDiscountAmount: 50,
        allocatedInvoiceDiscount: 50,
        discountAmount: 200, // 50 mem + 50 inv + 100 loyalty
        customerPayable: 400,
      },
      {
        id: "line-2",
        serviceName: "Color",
        unitPrice: 600,
        quantity: 1,
        lineTotal: 600,
        membershipDiscountAmount: 50,
        allocatedInvoiceDiscount: 50,
        discountAmount: 200, // 50 mem + 50 inv + 100 loyalty
        customerPayable: 400,
      },
    ],
    createdAt: "2026-12-01T10:00:00Z",
    updatedAt: "2026-12-01T10:00:00Z",
    ...overrides,
  };
}

describe("discountCalculation shared utility", () => {
  it("calculates invoice-level percentage discount strictly on post-loyalty payable (₹800 -> -₹80 -> ₹720)", () => {
    const invoice = makeInvoice();
    const preview = calculateDiscountPreview({
      invoice,
      scope: "invoice",
      selectedLineIds: [],
      discountType: "percentage",
      enteredValue: 10,
    });

    expect(preview).not.toBeNull();
    expect(preview!.totalEligibleAmount).toBe(800);
    expect(preview!.calculatedDiscountTotal).toBe(80);
    expect(preview!.estimatedNewPayable).toBe(720);
    expect(preview!.estimatedNewDue).toBe(720);
    expect(preview!.allocations.map((a) => a.allocatedDiscount)).toEqual([40, 40]);
    expect(preview!.allocations.map((a) => a.finalAmount)).toEqual([360, 360]);
  });

  it("calculates selected-items percentage discount leaving non-selected lines unchanged", () => {
    const invoice = makeInvoice({
      subtotal: 1400,
      discountTotal: 0,
      loyaltyDiscountAmount: 0,
      grossPayable: 1400,
      payableAmount: 1400,
      amountDue: 1400,
      items: [
        { id: "l1", serviceName: "Haircut", unitPrice: 300, quantity: 1, lineTotal: 300, customerPayable: 300 },
        { id: "l2", serviceName: "Hair colour", unitPrice: 500, quantity: 1, lineTotal: 500, customerPayable: 500 },
        { id: "l3", serviceName: "Facial", unitPrice: 200, quantity: 1, lineTotal: 200, customerPayable: 200 },
        { id: "l4", serviceName: "Manicure", unitPrice: 400, quantity: 1, lineTotal: 400, customerPayable: 400 },
      ],
    });

    const preview = calculateDiscountPreview({
      invoice,
      scope: "selected_lines",
      selectedLineIds: ["l1", "l2", "l3"],
      discountType: "percentage",
      enteredValue: 10,
    });

    expect(preview).not.toBeNull();
    expect(preview!.totalEligibleAmount).toBe(1000);
    expect(preview!.calculatedDiscountTotal).toBe(100);
    expect(preview!.estimatedNewPayable).toBe(1300);
    expect(preview!.allocations.map((a) => a.id)).toEqual(["l1", "l2", "l3"]);
    expect(preview!.allocations.map((a) => a.allocatedDiscount)).toEqual([30, 50, 20]);
  });

  it("allocates fixed amounts proportionally in paise with remainder on last eligible line", () => {
    expect(allocateAmountProportionallyLastLineRemainder(100, [100, 100, 100])).toEqual([
      33.33, 33.33, 33.34,
    ]);
    expect(allocateAmountProportionallyLastLineRemainder(10, [100, 100, 0])).toEqual([
      5, 5, 0,
    ]);
    expect(allocateAmountProportionallyLastLineRemainder(500, [200, 100])).toEqual([
      200, 100,
    ]);
  });

  it("excludes subscription-covered and zero-payable lines from eligible lines", () => {
    const invoice = makeInvoice({
      items: [
        { id: "l1", serviceName: "Paid", unitPrice: 500, quantity: 1, lineTotal: 500, customerPayable: 500 },
        {
          id: "l2",
          serviceName: "Covered",
          unitPrice: 400,
          quantity: 1,
          lineTotal: 400,
          isCoveredBySubscription: true,
          subscriptionCoveredAmount: 400,
          customerPayable: 0,
        },
        { id: "l3", serviceName: "Zeroed", unitPrice: 200, quantity: 1, lineTotal: 200, customerPayable: 0 },
      ],
    });

    expect(getEligibleDiscountLines(invoice).map((l) => l.id)).toEqual(["l1"]);
    expect(getExcludedDiscountLineCounts(invoice)).toEqual({
      subscriptionCoveredCount: 1,
      zeroPayableCount: 1,
    });
    expect(getLineRemainingPayable(invoice.items[1])).toBe(0);
    expect(getLineRemainingPayable(invoice.items[2])).toBe(0);
  });

  it("flags isExceedingPaidAmount when discount would push payable below amountPaid", () => {
    const invoice = makeInvoice({ amountPaid: 750, amountDue: 50, paymentStatus: "partially_paid" });
    const preview = calculateDiscountPreview({
      invoice,
      scope: "invoice",
      selectedLineIds: [],
      discountType: "percentage",
      enteredValue: 10, // 800 - 80 = 720 < 750 paid
    });

    expect(preview).not.toBeNull();
    expect(preview!.isExceedingPaidAmount).toBe(true);
    expect(preview!.estimatedNewPayable).toBe(720);
  });

  it("normalizeInvoice preserves lineDiscountTotal, allocatedInvoiceDiscount, discountAmount, and calculationBasis", () => {
    const normalized = normalizeInvoice({
      _id: "inv-norm",
      status: "draft",
      subtotal: 1200,
      discountTotal: 400,
      loyaltyDiscountAmount: 200,
      payableAmount: 800,
      amountPaid: 0,
      amountDue: 800,
      lines: [
        {
          _id: "line-1",
          name: "Haircut",
          unitPrice: 1200,
          quantity: 1,
          lineTotal: 1200,
          lineDiscountTotal: 50,
          allocatedInvoiceDiscount: 100,
          discountAmount: 400,
          customerPayable: 800,
          appliedDiscounts: [
            {
              _id: "d1",
              discountLevel: "line",
              discountType: "fixed",
              enteredValue: 50,
              calculatedAmount: 50,
              calculationBasis: "post_loyalty",
              reason: "Test",
            },
          ],
        },
      ],
    });

    expect(normalized.items[0].lineDiscountTotal).toBe(50);
    expect(normalized.items[0].allocatedInvoiceDiscount).toBe(100);
    expect(normalized.items[0].discountAmount).toBe(400);
    expect(normalized.items[0].customerPayable).toBe(800);
    expect(normalized.items[0].appliedDiscounts?.[0].calculationBasis).toBe("post_loyalty");
  });
});

describe("getInvoiceDiscountBreakdown", () => {
  it("surfaces unitemized manual discount embedded in discountTotal for legacy/pre-fix invoices", () => {
    const breakdown = getInvoiceDiscountBreakdown(
      makeInvoice({
        subtotal: 57000,
        lineDiscountsTotal: 0,
        invoiceDiscountsTotal: 0,
        loyaltyDiscountAmount: 30,
        discountTotal: 430,
        grossPayable: 56570,
        payableAmount: 56570,
        items: [
          {
            id: "l1",
            serviceName: "Membership: Custom Customer Membership",
            unitPrice: 50000,
            quantity: 1,
            lineTotal: 50000,
            membershipDiscountAmount: 0,
            discountAmount: 70.61,
            customerPayable: 49929.39,
          },
          {
            id: "l2",
            serviceName: "Body Massage Aroma",
            unitPrice: 2500,
            quantity: 1,
            lineTotal: 2500,
            membershipDiscountAmount: 125,
            discountAmount: 128.35,
            customerPayable: 2371.65,
          },
          {
            id: "l3",
            serviceName: "Body Scrub with Pack",
            unitPrice: 4500,
            quantity: 1,
            lineTotal: 4500,
            membershipDiscountAmount: 225,
            discountAmount: 231.04,
            customerPayable: 4268.96,
          },
        ],
      }),
    );

    expect(breakdown.membershipDiscountTotal).toBe(350);
    expect(breakdown.loyaltyDiscountAmount).toBe(30);
    expect(breakdown.manualUnitemizedDiscount).toBe(50);
    expect(breakdown.effectiveManualInvoiceDiscount).toBe(50);
  });

  it("does not double-count structured invoice or line discounts", () => {
    const breakdown = getInvoiceDiscountBreakdown(
      makeInvoice({
        subtotal: 1500,
        lineDiscountsTotal: 200,
        invoiceDiscountsTotal: 100,
        loyaltyDiscountAmount: 0,
        discountTotal: 300,
        items: [],
      }),
    );

    expect(breakdown.manualUnitemizedDiscount).toBe(0);
    expect(breakdown.effectiveManualInvoiceDiscount).toBe(100);
  });

  it("does not treat coupon discount as manual unitemized discount", () => {
    const breakdown = getInvoiceDiscountBreakdown(
      makeInvoice({
        subtotal: 1000,
        lineDiscountsTotal: 0,
        invoiceDiscountsTotal: 0,
        loyaltyDiscountAmount: 0,
        discountTotal: 200,
        coupon: {
          couponId: "c1",
          code: "SAVE200",
          codeUpper: "SAVE200",
          discountType: "fixed",
          discountValue: 200,
          calculatedDiscountAmount: 200,
          appliedAt: "2026-12-30T06:00:00Z",
        },
        items: [],
      }),
    );

    expect(breakdown.couponDiscountTotal).toBe(200);
    expect(breakdown.manualUnitemizedDiscount).toBe(0);
    expect(breakdown.effectiveManualInvoiceDiscount).toBe(0);
  });
});

describe("getLineDiscountBreakdown", () => {
  it("reconciles unitemized manual + loyalty shares on pre-fix lines", () => {
    const invoice = makeInvoice({
      subtotal: 57000,
      lineDiscountsTotal: 0,
      invoiceDiscountsTotal: 0,
      loyaltyDiscountAmount: 30,
      discountTotal: 430,
      items: [
        {
          id: "l1",
          serviceName: "Membership",
          unitPrice: 50000,
          quantity: 1,
          lineTotal: 50000,
          membershipDiscountAmount: 0,
          allocatedInvoiceDiscount: 0,
          discountAmount: 70.61,
          customerPayable: 49929.39,
        },
        {
          id: "l2",
          serviceName: "Body Massage Aroma",
          unitPrice: 2500,
          quantity: 1,
          lineTotal: 2500,
          membershipDiscountAmount: 125,
          allocatedInvoiceDiscount: 0,
          discountAmount: 128.35,
          customerPayable: 2371.65,
        },
      ],
    });

    const b1 = getLineDiscountBreakdown(invoice.items[0], invoice);
    expect(b1.totalLineDiscount).toBe(70.61);
    expect(b1.otherAllocatedDiscount).toBe(70.61);
    expect(b1.otherAllocatedLabel).toBe("Manual & loyalty share");
    expect(b1.summaryLabel).toBe("Manual & loyalty share");

    const b2 = getLineDiscountBreakdown(invoice.items[1], invoice);
    expect(b2.membershipDiscountAmount).toBe(125);
    expect(b2.otherAllocatedDiscount).toBe(3.35);
    expect(b2.totalLineDiscount).toBe(128.35);
    expect(b2.summaryLabel).toBe("Member + disc.");
  });

  it("includes Apply Discount dialog line and allocated invoice discounts in totalLineDiscount", () => {
    const invoice = makeInvoice({
      subtotal: 2500,
      lineDiscountsTotal: 200,
      invoiceDiscountsTotal: 50,
      loyaltyDiscountAmount: 0,
      discountTotal: 375,
      items: [
        {
          id: "l1",
          serviceName: "Facial",
          unitPrice: 2500,
          quantity: 1,
          lineTotal: 2500,
          membershipDiscountAmount: 125,
          lineDiscountTotal: 200,
          allocatedInvoiceDiscount: 50,
          discountAmount: 375,
          customerPayable: 2125,
        },
      ],
    });

    const breakdown = getLineDiscountBreakdown(invoice.items[0], invoice);
    expect(breakdown.membershipDiscountAmount).toBe(125);
    expect(breakdown.lineDiscountTotal).toBe(200);
    expect(breakdown.allocatedInvoiceDiscount).toBe(50);
    expect(breakdown.otherAllocatedDiscount).toBe(0);
    expect(breakdown.totalLineDiscount).toBe(375);
    expect(breakdown.summaryLabel).toBe("Member + disc.");
  });

  it("labels remaining discount as Loyalty share when no unitemized manual discount exists", () => {
    const invoice = makeInvoice({
      subtotal: 2000,
      lineDiscountsTotal: 0,
      invoiceDiscountsTotal: 50,
      loyaltyDiscountAmount: 30,
      discountTotal: 80,
      items: [
        {
          id: "l1",
          serviceName: "Hair Spa",
          unitPrice: 2000,
          quantity: 1,
          lineTotal: 2000,
          membershipDiscountAmount: 0,
          lineDiscountTotal: 0,
          allocatedInvoiceDiscount: 50,
          discountAmount: 80,
          customerPayable: 1920,
        },
      ],
    });

    const breakdown = getLineDiscountBreakdown(invoice.items[0], invoice);
    expect(breakdown.allocatedInvoiceDiscount).toBe(50);
    expect(breakdown.otherAllocatedDiscount).toBe(30);
    expect(breakdown.otherAllocatedLabel).toBe("Loyalty share");
    expect(breakdown.totalLineDiscount).toBe(80);
  });
});
