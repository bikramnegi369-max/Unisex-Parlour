import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import SupplierInvoicesView from "../components/SupplierInvoicesView";

const mocks = vi.hoisted(() => ({
  createInvoice: { mutateAsync: vi.fn(), isPending: false },
  recordPayment: { mutateAsync: vi.fn(), isPending: false },
}));

vi.mock("../hooks/useProcurement", () => ({
  useSupplierInvoices: () => ({ data: { data: [] } }),
  useCreateSupplierInvoice: () => mocks.createInvoice,
  useSupplierPayments: () => ({ data: { data: [] } }),
  useRecordSupplierPayment: () => mocks.recordPayment,
  useSuppliers: () => ({
    data: {
      data: [{ id: "supplier-1", name: "Supplier One" }],
    },
  }),
  usePurchaseOrders: () => ({
    data: {
      data: [
        {
          id: "po-1",
          poNumber: "PO-001",
          status: "ordered",
          totalAmount: 4321,
        },
      ],
    },
  }),
}));

vi.mock("@/hooks/useBranchContext", () => ({
  useBranchContext: () => ({ currentBranchId: "branch-1" }),
}));

vi.mock("@/features/auth/hooks/useAuth", () => ({
  useAuth: () => ({ user: { permissions: [] } }),
}));

vi.mock("@/lib/permissions", () => ({
  hasPermission: () => true,
}));

describe("SupplierInvoicesView purchase order selection", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("fills the total bill amount from the selected purchase order", () => {
    render(<SupplierInvoicesView />);

    fireEvent.click(screen.getByRole("button", { name: /log vendor bill/i }));

    const purchaseOrderSelect = screen.getAllByRole("combobox")[1];
    fireEvent.change(purchaseOrderSelect, { target: { value: "po-1" } });

    expect(screen.getByRole("spinbutton")).toHaveValue(4321);
  });
});
