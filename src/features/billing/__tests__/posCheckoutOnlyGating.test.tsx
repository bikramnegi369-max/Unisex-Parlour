import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, cleanup, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import saleBasketReducer from "@/store/slices/saleBasketSlice";
import { SalesWorkspaceView } from "../components/SalesWorkspaceView";
import * as billingApi from "../api/billing.api";
import * as membershipsApi from "@/features/memberships/api/memberships.api";
import * as plansApi from "@/features/subscriptions/api/plans.api";
import * as subscriptionsApi from "@/features/subscriptions/api/subscriptions.api";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock("@/hooks/useBranchContext", () => ({
  useBranchContext: () => ({
    currentBranchId: "branch-1",
    currentBranch: { id: "branch-1", name: "Main Branch" },
    availableBranches: [{ id: "branch-1", name: "Main Branch" }],
    isAllBranchesSelected: false,
    getBranchName: () => "Main Branch",
    getBranchQueryKey: (key: string, rest: unknown[] = []) => [key, "branch-1", ...rest],
  }),
}));

vi.mock("@/features/auth/hooks/useAuth", () => ({
  useAuth: () => ({
    isAuthenticated: true,
    user: {
      id: "cashier-1",
      name: "Checkout Cashier",
      role: "cashier",
      permissions: ["billing.checkout"],
      hasOrgWideAccess: false,
    },
  }),
}));

vi.mock("@/features/appointments/hooks/useAppointmentMutations", () => ({
  useUpdateAppointmentStatus: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

describe("POS /billing/sales/new permission gating for billing.checkout-only users", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(billingApi, "getCheckoutQueue").mockResolvedValue([]);
    vi.spyOn(billingApi, "getMembershipPlans").mockResolvedValue([]);
    vi.spyOn(membershipsApi, "getMembershipPlans").mockResolvedValue({
      data: [],
      meta: { total: 0, page: 1, limit: 100, totalPages: 1 },
    } as never);
    vi.spyOn(plansApi.subscriptionPlansApi, "getPlans").mockResolvedValue({
      data: [],
      meta: { total: 0, page: 1, limit: 100, totalPages: 1 },
    } as never);
    vi.spyOn(subscriptionsApi, "getSubscriptions").mockResolvedValue({
      data: [],
      meta: { total: 0, page: 1, limit: 50, totalPages: 1 },
    } as never);
  });

  afterEach(() => {
    cleanup();
  });

  it("loads scoped billing endpoints without firing unauthorized memberships/plans or subscription-plans queries", async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const store = configureStore({
      reducer: { saleBasket: saleBasketReducer },
    });

    render(
      <Provider store={store}>
        <QueryClientProvider client={queryClient}>
          <SalesWorkspaceView />
        </QueryClientProvider>
      </Provider>,
    );

    await waitFor(() => {
      expect(billingApi.getCheckoutQueue).toHaveBeenCalledTimes(1);
      expect(billingApi.getMembershipPlans).toHaveBeenCalledTimes(1);
    });

    expect(membershipsApi.getMembershipPlans).not.toHaveBeenCalled();
    expect(plansApi.subscriptionPlansApi.getPlans).not.toHaveBeenCalled();
    expect(subscriptionsApi.getSubscriptions).not.toHaveBeenCalled();
  });
});
