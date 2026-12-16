import { describe, it, expect, vi, beforeEach } from "vitest";
import { render } from "@testing-library/react";
import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const mockGetOverview = vi.fn();
let mockPermissions: string[] = [];

vi.mock("@/features/auth/hooks/useAuth", () => ({
  useAuth: () => ({
    user: { id: "u1", permissions: mockPermissions },
    isAuthenticated: true,
  }),
}));

vi.mock("@/features/procurement/api/procurement.api", () => ({
  procurementApi: {
    getOverview: (...args: unknown[]) => mockGetOverview(...args),
  },
}));

vi.mock("@/features/finance/hooks/useFinance", () => ({
  useSupplierObligations: () => ({ data: [], isLoading: false, isError: false }),
}));

vi.mock("@/features/settings/hooks/useRegionalFormatters", () => ({
  useRegionalFormatters: () => ({
    formatCurrency: (v: number) => `$${v}`,
    formatDate: (v: string) => v,
  }),
}));

vi.mock("@/hooks/useBranchContext", () => ({
  useBranchContext: () => ({ branchId: "b1", organizationId: "o1" }),
}));

vi.mock("@/features/finance/hooks/useFinancialAlerts", () => ({
  useFinancialAlerts: () => ({ data: { supplierPayables: [] }, isLoading: false }),
}));

import SupplierObligationsView from "../components/SupplierObligationsView";

describe("Finance procurement overview query gating", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetOverview.mockResolvedValue({ data: { totalPayable: 0 } });
  });

  it("skips GET /procurement/overview when user has finance.view without procurement.orders.view", () => {
    mockPermissions = ["finance.view"];
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <SupplierObligationsView />
      </QueryClientProvider>
    );
    expect(mockGetOverview).not.toHaveBeenCalled();
  });

  it("issues GET /procurement/overview when user has procurement.orders.view", () => {
    mockPermissions = ["finance.view", "procurement.orders.view"];
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <SupplierObligationsView />
      </QueryClientProvider>
    );
    expect(mockGetOverview).toHaveBeenCalledTimes(1);
  });
});
