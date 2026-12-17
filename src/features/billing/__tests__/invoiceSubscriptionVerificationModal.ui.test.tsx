// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import "@testing-library/jest-dom/vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { InvoiceSubscriptionVerificationModal } from "../components/InvoiceSubscriptionVerificationModal";
import type { Invoice } from "../types/billing.types";

const mockAuthUser = {
  id: "u1",
  name: "Front Desk",
  role: "receptionist",
  permissions: ["billing.checkout"],
};

const mockRequestOtp = vi.fn();
const mockVerifyOtp = vi.fn();
const mockManualOverride = vi.fn();
const mockFinalize = vi.fn();

vi.mock("@/features/auth/hooks/useAuth", () => ({
  useAuth: () => ({ user: mockAuthUser }),
}));

vi.mock("../hooks/useBillingMutations", () => ({
  useRequestInvoiceSubscriptionOtp: () => ({
    mutateAsync: mockRequestOtp,
    isPending: false,
  }),
  useVerifyInvoiceSubscriptionOtp: () => ({
    mutateAsync: mockVerifyOtp,
    isPending: false,
  }),
  useApplyInvoiceManualOverride: () => ({
    mutateAsync: mockManualOverride,
    isPending: false,
  }),
  useFinalizeInvoice: () => ({
    mutateAsync: mockFinalize,
    isPending: false,
  }),
}));

vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

const sampleInvoice: Invoice = {
  id: "inv-1",
  invoiceNumber: "INV-2026-001",
  organizationId: "org-1",
  branchId: "branch-1",
  customerId: "cust-1",
  appointmentId: "",
  status: "draft",
  paymentStatus: "unpaid",
  items: [],
  subtotal: 600,
  discountTotal: 0,
  grossPayable: 600,
  subscriptionCoveredAmount: 600,
  payableAmount: 0,
  amountPaid: 0,
  amountDue: 0,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  customer: { id: "cust-1", name: "Riya", phone: "+919876543210" },
  subscriptionVerification: {
    requiresVerification: true,
    hasUnverifiedCoveredServices: true,
    unverifiedCoveredServices: [
      {
        invoiceLineId: "line-1",
        serviceId: "svc-1",
        serviceName: "Classic Haircut",
        quantity: 1,
        appliedSubscriptionId: "sub-1",
        subscriptionCoveredAmount: 600,
        isSameCartUpsell: false,
      },
    ],
    preVerifiedServicesCount: 0,
    coverageHash: "hash-abc",
    coverageRevision: 0,
    maskedCustomerPhone: "******3210",
    authorization: null,
    activeChallenge: null,
  },
};

describe("InvoiceSubscriptionVerificationModal UI", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuthUser.role = "receptionist";
    mockAuthUser.permissions = ["billing.checkout"];
  });

  afterEach(() => {
    cleanup();
  });

  it("hides manual override controls when manager lacks subscriptions.otp_manual_override permission", () => {
    mockAuthUser.role = "manager";
    mockAuthUser.permissions = ["billing.checkout", "subscriptions.redeem"];

    render(
      <InvoiceSubscriptionVerificationModal
        invoice={sampleInvoice}
        isOpen={true}
        onClose={vi.fn()}
      />
    );

    expect(screen.getByText(/Classic Haircut/i)).toBeInTheDocument();
    expect(screen.getByText(/Send Verification OTP/i)).toBeInTheDocument();
    expect(screen.queryByText(/Manual Override/i)).not.toBeInTheDocument();
  });

  it("shows manual override tab to receptionist when subscriptions.otp_manual_override is assigned and requires reason", async () => {
    mockAuthUser.role = "receptionist";
    mockAuthUser.permissions = ["billing.checkout", "subscriptions.otp_manual_override"];

    mockManualOverride.mockResolvedValue({
      authorizationId: "auth-1",
      verificationMethod: "manual_override",
    });
    mockFinalize.mockResolvedValue({ ...sampleInvoice, status: "finalized" });

    const onClose = vi.fn();
    const onFinalized = vi.fn();

    render(
      <InvoiceSubscriptionVerificationModal
        invoice={sampleInvoice}
        isOpen={true}
        onClose={onClose}
        onFinalized={onFinalized}
      />
    );

    const overrideBtn = screen.getByRole("button", { name: /Manual Override/i });
    fireEvent.click(overrideBtn);

    expect(screen.getByText(/Audited Manual Override/i)).toBeInTheDocument();

    // Selecting operational_exception enforces mandatory explanation >= 5 chars
    const select = screen.getByRole("combobox");
    fireEvent.change(select, { target: { value: "operational_exception" } });
    fireEvent.click(screen.getByRole("button", { name: /Authorize Override & Finalize/i }));

    expect(
      await screen.findByText(/at least 5 characters/i)
    ).toBeInTheDocument();
    expect(mockManualOverride).not.toHaveBeenCalled();

    fireEvent.change(screen.getByPlaceholderText(/Provide context for the audit log/i), {
      target: { value: "Customer phone battery dead at reception desk" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Authorize Override & Finalize/i }));

    await waitFor(() => {
      expect(mockManualOverride).toHaveBeenCalledWith({
        id: "inv-1",
        payload: {
          branchId: "branch-1",
          reasonCode: "operational_exception",
          reasonText: "Customer phone battery dead at reception desk",
        },
      });
      expect(mockFinalize).toHaveBeenCalledWith({
        id: "inv-1",
        branchId: "branch-1",
        authorizationId: "auth-1",
      });
      expect(onFinalized).toHaveBeenCalled();
    });
  });

  it("handles SMS failure feedback and OTP verification error messages cleanly", async () => {
    mockAuthUser.role = "receptionist";
    mockAuthUser.permissions = ["billing.checkout", "subscriptions.otp_manual_override"];

    mockRequestOtp.mockRejectedValueOnce({
      response: {
        status: 502,
        data: {
          message: "Failed to send verification OTP via SMS",
          errorCode: "SMS_DELIVERY_FAILED",
          details: { errorCode: "SMS_DELIVERY_FAILED", challengeId: "chal-err" },
        },
      },
    });

    render(
      <InvoiceSubscriptionVerificationModal
        invoice={sampleInvoice}
        isOpen={true}
        onClose={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: /Send Verification OTP/i }));

    expect(await screen.findByText(/Failed to send verification OTP via SMS/i)).toBeInTheDocument();
    expect(await screen.findByText(/Switch to authorized manual override/i)).toBeInTheDocument();
  });
});
