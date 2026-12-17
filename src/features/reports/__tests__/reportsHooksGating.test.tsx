import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React from "react";
import {
  useReportsOverview,
  useRevenueReport,
  useStaffPerformanceReport,
  useCustomerRetentionReport,
  useServiceAnalyticsReport,
  useInventoryReport,
} from "../hooks/useReports";
import { reportsApi } from "../api/reports.api";

const mocks = vi.hoisted(() => ({
  useAuth: vi.fn(),
  branchKey: "branch-a",
}));

vi.mock("@/features/auth/hooks/useAuth", () => ({
  useAuth: () => mocks.useAuth(),
}));

vi.mock("@/hooks/useBranchContext", () => ({
  useBranchContext: () => ({
    branchKey: mocks.branchKey,
  }),
}));

vi.mock("../api/reports.api", () => ({
  reportsApi: {
    getOverview: vi.fn().mockResolvedValue({}),
    getRevenueReport: vi.fn().mockResolvedValue({}),
    getStaffPerformanceReport: vi.fn().mockResolvedValue({}),
    getCustomerRetentionReport: vi.fn().mockResolvedValue({}),
    getServiceAnalyticsReport: vi.fn().mockResolvedValue({}),
    getInventoryReport: vi.fn().mockResolvedValue({}),
  },
}));

const params = { startDate: "2026-12-01", endDate: "2026-12-15" };

const createWrapper = () => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return function TestWrapper({ children }: { children: React.ReactNode }) {
    return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
  };
};

describe("Reports hooks permission gating & branch isolation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.branchKey = "branch-a";
  });

  it("triggers zero requests when unauthenticated or lacking report permissions", () => {
    mocks.useAuth.mockReturnValue({
      isAuthenticated: true,
      user: { id: "u-1", role: "staff", permissions: [] },
    });
    const wrapper = createWrapper();

    const paginatedParams = { ...params, page: 1, limit: 20 };
    const inventoryParams = { ...params, lowStockPage: 1, lowStockLimit: 20, movementPage: 1, movementLimit: 20 };

    renderHook(() => useReportsOverview(params), { wrapper });
    renderHook(() => useRevenueReport(paginatedParams), { wrapper });
    renderHook(() => useStaffPerformanceReport(paginatedParams), { wrapper });
    renderHook(() => useCustomerRetentionReport(paginatedParams), { wrapper });
    renderHook(() => useServiceAnalyticsReport({ ...paginatedParams, categoryPage: 1, categoryLimit: 20 }), { wrapper });
    renderHook(() => useInventoryReport(inventoryParams), { wrapper });

    expect(reportsApi.getOverview).not.toHaveBeenCalled();
    expect(reportsApi.getRevenueReport).not.toHaveBeenCalled();
    expect(reportsApi.getStaffPerformanceReport).not.toHaveBeenCalled();
    expect(reportsApi.getCustomerRetentionReport).not.toHaveBeenCalled();
    expect(reportsApi.getServiceAnalyticsReport).not.toHaveBeenCalled();
    expect(reportsApi.getInventoryReport).not.toHaveBeenCalled();
  });

  it("allows overview with any one of its five permissions and gates specific reports strictly", async () => {
    mocks.useAuth.mockReturnValue({
      isAuthenticated: true,
      user: { id: "u-2", role: "manager", permissions: ["reports.inventory.view"] },
    });
    const wrapper = createWrapper();

    const paginatedParams = { ...params, page: 1, limit: 20 };
    const inventoryParams = { ...params, lowStockPage: 1, lowStockLimit: 20, movementPage: 1, movementLimit: 20 };

    renderHook(() => useReportsOverview(params), { wrapper });
    renderHook(() => useInventoryReport(inventoryParams), { wrapper });
    renderHook(() => useRevenueReport(paginatedParams), { wrapper });

    await waitFor(() => {
      expect(reportsApi.getOverview).toHaveBeenCalledTimes(1);
      expect(reportsApi.getInventoryReport).toHaveBeenCalledTimes(1);
    });
    expect(reportsApi.getRevenueReport).not.toHaveBeenCalled();
  });

  it("refetches with distinct query key when branchKey changes", async () => {
    mocks.useAuth.mockReturnValue({
      isAuthenticated: true,
      user: { id: "u-3", role: "owner", permissions: ["reports.revenue.view"] },
    });
    const wrapper = createWrapper();

    const { rerender } = renderHook(() => useRevenueReport({ ...params, page: 1, limit: 20 }), { wrapper });
    await waitFor(() => expect(reportsApi.getRevenueReport).toHaveBeenCalledTimes(1));

    mocks.branchKey = "branch-b";
    rerender();
    await waitFor(() => expect(reportsApi.getRevenueReport).toHaveBeenCalledTimes(2));
  });
});
