// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import "@testing-library/jest-dom/vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import saleBasketReducer, {
  addWalkinServiceToBasket,
  updateWalkinServiceQuantity,
  recalculateSubscriptionCoverage,
} from "@/store/slices/saleBasketSlice";
import { SalesWorkspaceView } from "../components/SalesWorkspaceView";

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
    getBranchQueryKey: (key: string, rest: unknown[] = []) => [
      key,
      "branch-1",
      ...rest,
    ],
  }),
}));

vi.mock("@/features/auth/hooks/useAuth", () => ({
  useAuth: () => ({
    isAuthenticated: true,
    user: {
      id: "user-1",
      name: "Cashier",
      role: "cashier",
      permissions: ["billing.checkout", "billing.view", "employees.view"],
      hasOrgWideAccess: true,
    },
  }),
}));

vi.mock("@/features/customers/hooks/useCustomers", () => ({
  useCustomers: () => ({
    data: {
      data: [{ id: "cust-1", name: "Priya", phone: "+919876543210" }],
    },
    isLoading: false,
  }),
}));

vi.mock("@/features/customers/hooks/useCustomer", () => ({
  useCustomer: () => ({
    data: { id: "cust-1", name: "Priya", phone: "+919876543210", loyaltyPoints: 0 },
    isLoading: false,
  }),
}));

vi.mock("@/features/customers/components/CustomerSelector", () => ({
  CustomerSelector: ({
    onChange,
  }: {
    value: string;
    onChange: (id: string, obj?: unknown) => void;
  }) => (
    <button
      type="button"
      onClick={() =>
        onChange("cust-1", {
          id: "cust-1",
          name: "Priya",
          phone: "+919876543210",
        })
      }
    >
      Select Priya
    </button>
  ),
}));

vi.mock("@/features/services/hooks/services/useServices", () => ({
  useServices: () => ({
    data: {
      data: [
        {
          id: "svc-haircut",
          name: "Classic Haircut",
          duration: 30,
          pricing: { basePrice: 500 },
          categoryId: "cat-hair",
        },
        {
          id: "svc-facial",
          name: "Gold Facial",
          duration: 60,
          pricing: { basePrice: 1200 },
          categoryId: "cat-skin",
        },
      ],
    },
    isLoading: false,
  }),
}));

vi.mock("@/features/services/hooks/categories/useServiceCategories", () => ({
  useServiceCategories: () => ({
    categories: [{ id: "cat-hair", name: "Hair" }],
    isLoading: false,
  }),
}));

vi.mock("@/features/inventory/hooks/useInventory", () => ({
  useProducts: () => ({ data: { data: [] }, isLoading: false }),
  useBranchStock: () => ({ data: { data: [] }, isLoading: false }),
}));

vi.mock("@/features/subscriptions/hooks/useSubscriptions", () => ({
  useSubscriptions: () => ({
    data: {
      data: [
        {
          id: "sub-1",
          subscriptionCode: "SUB-101",
          status: "active",
          permittedBranchIds: ["branch-1"],
          // Multi-member structure: root entitlements may differ from member's remaining quota
          entitlements: [{ serviceId: "svc-haircut", remainingQuantity: 0, totalQuantity: 4 }],
          members: [
            {
              customerId: "cust-1",
              status: "active",
              entitlements: [
                {
                  serviceId: "svc-haircut",
                  remainingQuantity: 2,
                  totalQuantity: 4,
                  isRedeemable: true,
                },
              ],
            },
          ],
        },
      ],
    },
    isLoading: false,
  }),
}));

vi.mock("@/features/subscriptions/hooks/useSubscriptionPlans", () => ({
  useSubscriptionPlans: () => ({ data: { data: [] }, isLoading: false }),
}));

vi.mock("@/features/subscriptions/hooks/useCreateSubscription", () => ({
  useCreateSubscription: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

vi.mock("@/features/memberships/hooks/useMemberships", () => ({
  useCustomerActiveBenefits: () => ({ data: null }),
  useCustomerMemberships: () => ({ data: { data: [] }, isLoading: false }),
  useSellMembership: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useCreateMembershipPlan: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useMembershipPlans: () => ({ data: { data: [] }, isLoading: false }),
}));

vi.mock("../hooks/useBillingQueries", () => ({
  useCheckoutQueue: () => ({ data: { data: [] }, isLoading: false }),
  useMembershipPlans: () => ({ data: { data: [] }, isLoading: false }),
}));

vi.mock("../hooks/useBillingMutations", () => ({
  useCreateInvoice: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

vi.mock("@/features/loyalty/hooks/useLoyaltyQueries", () => ({
  useLoyaltyProgram: () => ({ data: null }),
  useRedemptionPreview: () => ({ data: null }),
}));

vi.mock("@/features/appointments/hooks/useAppointmentMutations", () => ({
  useUpdateAppointmentStatus: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

const mockUseEmployees = vi.fn((...args: unknown[]) => {
  void args;
  return {
  data: {
    data: [
      { id: "emp-stylist", name: "Aarti Stylist", designation: "Senior Stylist", staffCode: "STF-01" },
    ],
  },
  isLoading: false,
  isError: false,
  };
});

vi.mock("@/features/employees/hooks/useEmployeeQueries", () => ({
  useEmployees: (params: unknown, opts: unknown) => mockUseEmployees(params, opts),
}));

describe("Walk-in Services: Single Selection & Subscription Coverage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
  });

  afterEach(() => {
    cleanup();
  });

  it("saleBasketSlice never increments a walk-in service beyond quantity 1", () => {
    const store = configureStore({
      reducer: { saleBasket: saleBasketReducer },
    });

    store.dispatch(
      addWalkinServiceToBasket({
        serviceId: "svc-haircut",
        name: "Classic Haircut",
        unitPrice: 500,
        quantity: 1,
      }),
    );
    store.dispatch(
      addWalkinServiceToBasket({
        serviceId: "svc-haircut",
        name: "Classic Haircut",
        unitPrice: 500,
        quantity: 1,
      }),
    );
    store.dispatch(
      updateWalkinServiceQuantity({ serviceId: "svc-haircut", quantity: 5 }),
    );

    const state = store.getState().saleBasket;
    expect(state.walkinServiceLines).toHaveLength(1);
    expect(state.walkinServiceLines[0].quantity).toBe(1);

    store.dispatch(
      recalculateSubscriptionCoverage({
        subscriptions: [
          {
            id: "sub-1",
            subscriptionCode: "SUB-101",
            entitlements: [{ serviceId: "svc-haircut", remainingQuantity: 2 }],
          },
        ],
      }),
    );

    const updated = store.getState().saleBasket;
    expect(updated.walkinServiceLines[0].isCoveredBySubscription).toBe(true);
    expect(updated.walkinServiceLines[0].appliedSubscriptionId).toBe("sub-1");
  });

  it("disables re-adding a walk-in service, hides quantity stepper in basket, and resolves member subscription coverage", () => {
    const store = configureStore({
      reducer: { saleBasket: saleBasketReducer },
    });
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <Provider store={store}>
        <QueryClientProvider client={queryClient}>
          <SalesWorkspaceView />
        </QueryClientProvider>
      </Provider>,
    );

    // Select customer first
    fireEvent.click(screen.getByRole("button", { name: "Select Priya" }));

    // Switch to Walk-in Services tab
    fireEvent.click(screen.getByRole("button", { name: /Walk-in Services/i }));

    // Add Classic Haircut once
    const addButtons = screen.getAllByRole("button", { name: /^Add$/i });
    fireEvent.click(addButtons[0]);

    // Button becomes disabled "Added"
    expect(screen.getByRole("button", { name: /Added/i })).toBeDisabled();

    // Basket shows Plan Quota & ₹0 from member-level subscription entitlement
    expect(screen.getByText("Plan Quota")).toBeInTheDocument();
    expect(screen.getByText("Sub #SUB-101")).toBeInTheDocument();

    // Quantity stepper buttons must NOT exist for walk-in service
    expect(
      screen.queryByRole("button", { name: /Increase service quantity/i }),
    ).toBeNull();
    expect(
      screen.queryByRole("button", { name: /Decrease service quantity/i }),
    ).toBeNull();

    // Walk-in service attribution queries stylists via service_execution context
    expect(mockUseEmployees).toHaveBeenCalledWith(
      expect.objectContaining({ context: "service_execution" }),
      expect.anything(),
    );
  });
});
