import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook } from "@testing-library/react";
import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

let mockPermissions: string[] = [];
const mockGetInvoices = vi.fn();
const mockGetSubscriptions = vi.fn();
const mockGetCustomerMemberships = vi.fn();

vi.mock("@/hooks/useBranchContext", () => ({
  useBranchContext: () => ({
    branchId: "b1",
    currentBranchId: "b1",
    organizationId: "o1",
    getBranchQueryKey: (k: string, p?: unknown[]) => [k, ...(p ?? [])],
  }),
}));

vi.mock("@/features/auth/hooks/useAuth", () => ({
  useAuth: () => ({
    user: { id: "u1", permissions: mockPermissions },
    isAuthenticated: true,
  }),
}));

vi.mock("@/features/billing/api/billing.api", () => ({
  getInvoices: (...args: unknown[]) => mockGetInvoices(...args),
}));

vi.mock("@/features/subscriptions/api/subscriptions.api", () => ({
  getSubscriptions: (...args: unknown[]) => mockGetSubscriptions(...args),
  subscriptionsApi: {
    getSubscriptions: (...args: unknown[]) => mockGetSubscriptions(...args),
  },
}));

vi.mock("@/features/memberships/api/memberships.api", () => ({
  getCustomerMemberships: (...args: unknown[]) => mockGetCustomerMemberships(...args),
  membershipsApi: {
    getCustomerMemberships: (...args: unknown[]) => mockGetCustomerMemberships(...args),
  },
}));

import { useInvoices } from "@/features/billing/hooks/useBillingQueries";
import { useSubscriptions } from "@/features/subscriptions/hooks/useSubscriptions";
import { useCustomerMemberships } from "@/features/memberships/hooks/useMemberships";
import { hasPermission } from "@/lib/permissions";

function wrapper({ children }: { children: React.ReactNode }) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
}

describe("Customer Details supporting tab query gating", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetInvoices.mockResolvedValue({ data: [] });
    mockGetSubscriptions.mockResolvedValue({ data: [] });
    mockGetCustomerMemberships.mockResolvedValue({ data: [] });
  });

  it("does not issue billing, subscription, or membership queries for customers.view-only users", () => {
    mockPermissions = ["customers.view"];
    renderHook(() => useInvoices({ customerId: "c1" }), { wrapper });
    renderHook(() => useSubscriptions({ customerId: "c1" }), { wrapper });
    renderHook(() => useCustomerMemberships({ customerId: "c1" }), { wrapper });

    expect(mockGetInvoices).not.toHaveBeenCalled();
    expect(mockGetSubscriptions).not.toHaveBeenCalled();
    expect(mockGetCustomerMemberships).not.toHaveBeenCalled();
  });

  it("issues each supporting query only when its corresponding module permission is present", () => {
    mockPermissions = ["customers.view", "billing.view", "subscriptions.view", "memberships.view"];
    renderHook(() => useInvoices({ customerId: "c1" }), { wrapper });
    renderHook(() => useSubscriptions({ customerId: "c1" }), { wrapper });
    renderHook(() => useCustomerMemberships({ customerId: "c1" }), { wrapper });

    expect(mockGetInvoices).toHaveBeenCalledTimes(1);
    expect(mockGetSubscriptions).toHaveBeenCalledTimes(1);
    expect(mockGetCustomerMemberships).toHaveBeenCalledTimes(1);
  });

  it("gates loyalty adjustment actions on loyalty.adjust without blocking customers.view", () => {
    const viewOnly = { id: "u1", permissions: ["customers.view"] };
    const withLoyalty = { id: "u2", permissions: ["customers.view", "loyalty.adjust"] };
    expect(hasPermission(viewOnly as never, "loyalty.adjust")).toBe(false);
    expect(hasPermission(withLoyalty as never, "loyalty.adjust")).toBe(true);
  });
});
