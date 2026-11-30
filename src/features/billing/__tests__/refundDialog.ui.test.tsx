import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type {
  RefundContextResponse,
  RefundPreviewResponse,
} from "../api/billing.api";

const apiMocks = vi.hoisted(() => ({
  getRefundContext: vi.fn(),
  previewRefund: vi.fn(),
  createRefundCase: vi.fn(),
  settleRefundCase: vi.fn(),
  retryRefundReversals: vi.fn(),
}));

const toastMocks = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
}));

vi.mock("../api/billing.api", () => apiMocks);
vi.mock("sonner", () => ({ toast: toastMocks }));
vi.mock("@/components/ui/dialog", () => ({
  Dialog: ({
    isOpen,
    title,
    onClose,
    children,
  }: {
    isOpen: boolean;
    title?: string;
    onClose: () => void;
    children: React.ReactNode;
  }) =>
    isOpen ? (
      <div role="dialog" aria-label={title}>
        <h2>{title}</h2>
        <button type="button" aria-label="Close dialog" onClick={onClose} />
        {children}
      </div>
    ) : null,
}));

import { RefundDialog } from "../components/RefundDialog";

const refundContext: RefundContextResponse = {
  invoiceId: "invoice-1",
  invoiceNumber: "INV-2026-001",
  invoiceStatus: "finalized",
  invoicePaymentStatus: "paid",
  eligibility: { isEligible: true, message: "Invoice is refundable." },
  summary: {
    originalPayablePaise: 50000,
    completedPaymentsPaise: 50000,
    completedRefundsPaise: 0,
    pendingReservedPaise: 0,
    refundableBalancePaise: 50000,
    netRetainedPaise: 50000,
    derivedRefundStatus: "not_refunded",
  },
  refundableItems: [
    {
      lineId: "line-1",
      lineType: "service",
      name: "Haircut",
      quantity: 1,
      returnedQuantity: 0,
      remainingQuantity: 1,
      customerPayablePaise: 50000,
      loyaltyAllocatedPaise: 0,
      lineNetRemainingPaise: 50000,
      maxRefundablePaise: 50000,
      isEligible: true,
      ineligibilityReason: null,
    },
  ],
  supportedRefundMethods: ["cash", "card", "upi", "other"],
  refundHistory: [],
};

const preview: RefundPreviewResponse = {
  refundMode: "financial_only",
  totalRefundAmountPaise: 12345,
  remainingRefundableBalancePaise: 37655,
  allocations: [],
  consequences: ["No linked item entitlements will be changed."],
  warnings: [],
  customerExplanation: "Financial-only refund for the invoice.",
};

const pendingSettlementContext: RefundContextResponse = {
  ...refundContext,
  eligibility: { isEligible: false, message: "Refund is already reserved." },
  summary: { ...refundContext.summary, refundableBalancePaise: 0 },
  refundHistory: [
    {
      _id: "refund-pending",
      id: "refund-pending",
      refundNumber: "REF-PENDING",
      refundMode: "financial_only",
      requestedAmountPaise: 5000,
      pendingAmountPaise: 5000,
      settledAmountPaise: 0,
      paymentSettlementStatus: "pending",
      status: "pending",
      reason: "Customer changed their mind",
      refundMethod: "cash",
      createdAt: "2026-11-30T10:00:00.000Z",
    },
  ],
};

const reconciliationContext: RefundContextResponse = {
  ...refundContext,
  reconciliationRequired: true,
  reconciliationReasons: [
    "CustomerMembership record not found for line 'Membership: Custom Customer Membership' (line-membership).",
  ],
  refundableItems: [
    {
      ...refundContext.refundableItems[0],
      lineId: "line-membership",
      lineType: "membership",
      name: "Membership: Custom Customer Membership",
      customerPayablePaise: 349900,
      lineNetRemainingPaise: 349900,
      maxRefundablePaise: 0,
      isEligible: false,
      ineligibilityReason: "RECONCILIATION_REQUIRED",
      benefitSummary: {
        lineId: "line-membership",
        entitlementId: null,
        entitlementType: "membership",
        name: "Membership: Custom Customer Membership",
        originalNetPaidPaise: 349900,
        lifetimeConsumedPaise: 0,
        pendingReservedUsagePaise: 0,
        previouslySettledRefundsPaise: 0,
        pendingRefundReservationsPaise: 0,
        remainingRefundablePaise: 349900,
        reconciliationRequired: true,
        reconciliationReasons: [
          "CustomerMembership record not found for line 'Membership: Custom Customer Membership' (line-membership).",
        ],
        usageHistory: [],
      },
    },
  ],
};

describe("RefundDialog", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    vi.unstubAllGlobals();
  });

  it("previews, confirms, and settles a financial-only refund in paise", async () => {
    apiMocks.getRefundContext
      .mockResolvedValueOnce(refundContext)
      .mockResolvedValueOnce({
        ...refundContext,
        refundHistory: [
          {
            _id: "refund-1",
            id: "refund-1",
            refundNumber: "REF-20261130-ABC123",
            refundMode: "financial_only",
            requestedAmountPaise: 12345,
            pendingAmountPaise: 0,
            settledAmountPaise: 12345,
            paymentSettlementStatus: "settled",
            status: "completed",
            reason: "Customer changed their mind",
            refundMethod: "cash",
            createdAt: "2026-11-30T10:00:00.000Z",
          },
        ],
      });
    apiMocks.previewRefund.mockResolvedValue(preview);
    apiMocks.createRefundCase.mockResolvedValue({
      refundCase: { _id: "refund-1" },
    });
    apiMocks.settleRefundCase.mockResolvedValue({ refundCase: {}, refundPayment: {} });
    vi.stubGlobal("crypto", { randomUUID: () => "refund-create-key" });

    render(
      <RefundDialog
        open
        onOpenChange={vi.fn()}
        invoiceId="invoice-1"
        branchId="branch-1"
      />,
    );

    await screen.findByRole("button", { name: /Financial-only/ });
    fireEvent.click(screen.getByRole("button", { name: /Financial-only/ }));
    fireEvent.change(screen.getByLabelText("Amount (₹)"), {
      target: { value: "123.45" },
    });
    fireEvent.change(
      screen.getByLabelText(/Reason for refund/),
      { target: { value: "Customer changed their mind" } },
    );

    fireEvent.click(screen.getByRole("button", { name: /Preview refund/i }));

    await screen.findByText("Refund Preview");
    expect(apiMocks.previewRefund).toHaveBeenCalledWith(
      "invoice-1",
      {
        refundMode: "financial_only",
        requestedAmountPaise: 12345,
        branchId: "branch-1",
      },
      "branch-1",
    );

    fireEvent.click(screen.getByRole("button", { name: /Continue to confirm/i }));
    fireEvent.click(screen.getByRole("button", { name: /Confirm refund/i }));

    await waitFor(() => {
      expect(apiMocks.settleRefundCase).toHaveBeenCalledWith(
        "invoice-1",
        "refund-1",
        { refundMethod: "cash", branchId: "branch-1" },
        "refund-settle-refund-1",
        "branch-1",
      );
    });
    expect(apiMocks.createRefundCase).toHaveBeenCalledWith(
      "invoice-1",
      {
        refundMode: "financial_only",
        requestedAmountPaise: 12345,
        branchId: "branch-1",
        refundMethod: "cash",
        reason: "Customer changed their mind",
      },
      "refund-create-key",
      "branch-1",
    );
    expect(await screen.findByText("REF-20261130-ABC123")).toBeInTheDocument();
  });

  it("explains reconciliation-blocked items and allows a financial-only preview", async () => {
    apiMocks.getRefundContext.mockResolvedValue(reconciliationContext);
    apiMocks.previewRefund.mockResolvedValue(preview);

    render(
      <RefundDialog
        open
        onOpenChange={vi.fn()}
        invoiceId="invoice-1"
        branchId="branch-1"
      />,
    );

    expect(
      await screen.findByRole("status", { name: "Refund reconciliation required" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Membership: Custom Customer Membership"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/CustomerMembership record not found/),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Financial-only/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    fireEvent.change(screen.getByLabelText("Amount (₹)"), {
      target: { value: "100.00" },
    });
    fireEvent.change(screen.getByLabelText(/Reason for refund/), {
      target: { value: "Customer requested refund" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Preview refund/i }));

    await screen.findByText("Refund Preview");
    expect(apiMocks.previewRefund).toHaveBeenCalledWith(
      "invoice-1",
      {
        refundMode: "financial_only",
        requestedAmountPaise: 10000,
        branchId: "branch-1",
      },
      "branch-1",
    );
  });

  it("allows a pending manual settlement to be safely retried from history", async () => {
    apiMocks.getRefundContext
      .mockResolvedValueOnce(pendingSettlementContext)
      .mockResolvedValueOnce({
        ...pendingSettlementContext,
        refundHistory: [
          {
            ...pendingSettlementContext.refundHistory[0],
            pendingAmountPaise: 0,
            settledAmountPaise: 5000,
            paymentSettlementStatus: "settled",
            status: "completed",
          },
        ],
      });
    apiMocks.settleRefundCase.mockResolvedValue({
      refundCase: {},
      refundPayment: {},
    });

    render(
      <RefundDialog
        open
        onOpenChange={vi.fn()}
        invoiceId="invoice-1"
        branchId="branch-1"
      />,
    );

    fireEvent.click(await screen.findByRole("button", { name: /Record settlement/i }));

    await waitFor(() => {
      expect(apiMocks.settleRefundCase).toHaveBeenCalledWith(
        "invoice-1",
        "refund-pending",
        { branchId: "branch-1" },
        "refund-settle-refund-pending",
        "branch-1",
      );
    });
    expect(await screen.findByText("settled")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Record settlement/i })).toBeNull();
  });
});
