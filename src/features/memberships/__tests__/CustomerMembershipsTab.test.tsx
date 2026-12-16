import React from "react";
import { describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { CustomerMembershipsTab } from "../components/CustomerMembershipsTab";

const { createInvoice, push } = vi.hoisted(() => ({
  createInvoice: vi.fn(),
  push: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("@/features/auth/hooks/useAuth", () => ({
  useAuth: () => ({
    user: { permissions: ["billing.checkout", "billing.view"] },
  }),
}));

vi.mock("@/hooks/useBranchContext", () => ({
  useBranchContext: () => ({
    currentBranchId: "branch-1",
    isAllBranchesSelected: false,
  }),
}));

vi.mock("@/lib/permissions", () => ({
  hasPermission: (user: { permissions?: string[] }, permission: string) =>
    user?.permissions?.includes(permission) ?? false,
}));

vi.mock("../hooks/useMemberships", () => ({
  useCustomerMembership: () => ({
    data: null,
    isLoading: false,
  }),
  useCustomerMemberships: () => ({
    data: {
      data: [
        {
          id: "membership-1",
          membershipCode: "MEM-001",
          customerId: "customer-1",
          payerCustomerId: "payer-1",
          customer: { name: "Beneficiary", phone: "123" },
          payer: { name: "Payer" },
          planSnapshot: { name: "Gold Plan", tier: "Gold", price: 5000 },
          status: "pending_payment",
          startDate: "2026-01-01",
          endDate: "2027-01-01",
          invoiceId: null,
        },
        {
          id: "membership-2",
          membershipCode: "MEM-002",
          customerId: "customer-2",
          payerCustomerId: "payer-1",
          customer: { name: "Invoiced Beneficiary", phone: "456" },
          payer: { name: "Payer" },
          planSnapshot: { name: "Gold Plan", tier: "Gold", price: 5000 },
          status: "pending_payment",
          startDate: "2026-01-01",
          endDate: "2027-01-01",
          invoiceId: { id: "invoice-2", invoiceNumber: "INV-002" },
        },
      ],
      total: 2,
      totalPages: 1,
    },
    isLoading: false,
    isFetching: false,
    refetch: vi.fn(),
  }),
  useCancelBeneficiaryMembership: () => ({
    mutateAsync: vi.fn(),
    isPending: false,
  }),
}));

vi.mock("@/features/billing/hooks/useBillingMutations", () => ({
  useCreateInvoice: () => ({
    mutateAsync: createInvoice,
    isPending: false,
  }),
}));

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

describe("CustomerMembershipsTab invoice actions", () => {
  it("generates an invoice for only the selected pending membership and links existing invoices", async () => {
    createInvoice.mockResolvedValue({
      id: "invoice-1",
      invoiceNumber: "INV-001",
    });

    render(<CustomerMembershipsTab canSell />);

    expect(screen.getByRole("link", { name: /view invoice/i })).toHaveAttribute(
      "href",
      "/billing/invoice-2",
    );
    expect(
      screen.getAllByRole("button", { name: "View Details" }),
    ).toHaveLength(2);
    expect(
      screen.getAllByRole("button", { name: "View Details" })[0],
    ).toHaveAttribute("title", "View Details");
    expect(screen.queryByText("View Details")).not.toBeInTheDocument();
    expect(screen.queryByText("Generate Invoice")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /generate invoice/i }));

    await waitFor(() => {
      expect(createInvoice).toHaveBeenCalledWith({
        branchId: "branch-1",
        customerId: "payer-1",
        membershipLines: [
          {
            customerMembershipId: "membership-1",
            billBeneficiarySeparately: true,
          },
        ],
      });
      expect(push).toHaveBeenCalledWith("/billing/invoice-1");
    });
  });
});
