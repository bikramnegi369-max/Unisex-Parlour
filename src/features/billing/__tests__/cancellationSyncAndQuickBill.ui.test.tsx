import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import React from "react";
import "@testing-library/jest-dom/vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import saleBasketReducer, { setBasketAppointment } from "@/store/slices/saleBasketSlice";
import { InvoiceList } from "../components/InvoiceList";
import { SalesWorkspaceView } from "../components/SalesWorkspaceView";
import { AppointmentDetailsDialog } from "@/features/appointments/components/AppointmentDetailsDialog";
import { useCancelSubscription } from "@/features/subscriptions/hooks/useCancelSubscription";
import { useUpdateSubscription } from "@/features/subscriptions/hooks/useUpdateSubscription";
import { useUpdateMemberBranchAccess } from "@/features/subscriptions/hooks/useUpdateMemberBranchAccess";
import { useRedeemSubscription } from "@/features/subscriptions/hooks/useRedeemSubscription";
import { useCancelBeneficiaryMembership } from "@/features/memberships/hooks/useMemberships";
import * as subscriptionsApi from "@/features/subscriptions/api/subscriptions.api";
import * as membershipsApi from "@/features/memberships/api/memberships.api";
import type { Appointment } from "@/features/appointments/types/appointment.types";

const mockPush = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/billing",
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
      id: "user-1",
      name: "Cashier",
      role: "owner",
      permissions: [
        "billing.view",
        "billing.checkout",
        "appointments.view",
        "appointments.update_status",
      ],
      hasOrgWideAccess: true,
    },
  }),
}));

vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

let mockQueueData: Appointment[] = [];

vi.mock("../hooks/useBillingQueries", () => ({
  useInvoices: () => ({
    data: { data: [], meta: { total: 0, totalPages: 1 } },
    isLoading: false,
    isFetching: false,
    isError: false,
    refetch: vi.fn(),
  }),
  useCheckoutQueue: () => ({
    data: mockQueueData,
    isLoading: false,
    isFetching: false,
    refetch: vi.fn(),
  }),
  useMembershipPlans: () => ({ data: [], isLoading: false }),
}));

vi.mock("../hooks/useBillingMutations", () => ({
  useCreateInvoice: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

vi.mock("@/features/appointments/hooks/useAppointments", () => ({
  useAppointment: () => ({ data: null, isLoading: false }),
  useTriggerAppointmentReminder: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useUpsellAppointmentSubscription: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useUpsellAppointmentMembership: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

vi.mock("@/features/appointments/hooks/useAppointmentMutations", () => ({
  useUpdateAppointmentStatus: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

vi.mock("@/features/services/hooks/services/useServices", () => ({
  useServices: () => ({ data: { data: [] }, isLoading: false }),
}));

vi.mock("@/features/services/hooks/categories/useServiceCategories", () => ({
  useServiceCategories: () => ({ data: { data: [] } }),
}));

vi.mock("@/features/inventory/hooks/useInventory", () => ({
  useProducts: () => ({ data: { data: [] }, isLoading: false }),
  useBranchStock: () => ({ data: { data: [] } }),
}));

vi.mock("@/features/customers/hooks/useCustomers", () => ({
  useCustomers: () => ({ data: { data: [] } }),
}));

vi.mock("@/features/customers/hooks/useCustomer", () => ({
  useCustomer: () => ({ data: { id: "cust-1", name: "Riya", phone: "9876543210", loyaltyPoints: 0 } }),
}));

vi.mock("@/features/subscriptions/hooks/useSubscriptions", () => ({
  useSubscriptions: () => ({ data: { data: [] } }),
}));

vi.mock("@/features/subscriptions/hooks/useSubscriptionPlans", () => ({
  useSubscriptionPlans: () => ({ data: { data: [] }, isLoading: false }),
}));

vi.mock("@/features/subscriptions/hooks/useCreateSubscription", () => ({
  useCreateSubscription: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

let mockCustomerBenefitsData: Record<string, unknown> = { hasActiveMembership: false, activeMemberships: [] };

vi.mock("@/features/memberships/hooks/useMemberships", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/features/memberships/hooks/useMemberships")>();
  return {
    ...actual,
    useCustomerMemberships: () => ({ data: { data: [] }, isLoading: false }),
    useSellMembership: () => ({ mutateAsync: vi.fn(), isPending: false }),
    useCreateMembershipPlan: () => ({ mutateAsync: vi.fn(), isPending: false }),
    useMembershipPlans: () => ({ data: { data: [] } }),
    useCustomerActiveBenefits: () => ({ data: mockCustomerBenefitsData }),
  };
});

vi.mock("@/features/loyalty/hooks/useLoyaltyQueries", () => ({
  useLoyaltyProgram: () => ({ data: null }),
  useRedemptionPreview: () => ({ data: null, isLoading: false, error: null }),
}));

describe("Cancellation Cache Invalidation, Quick Bill Navigation & Unified Workspace Sync", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    mockCustomerBenefitsData = { hasActiveMembership: false, activeMemberships: [] };
    mockQueueData = [
      {
        id: "apt-qb-1",
        appointmentCode: "APT-QB-001",
        organizationId: "org-1",
        branchId: "branch-1",
        customerId: "cust-1",
        customer: { id: "cust-1", name: "Riya Sharma", phone: "9876543210" },
        serviceIds: ["srv-1"],
        services: [
          {
            serviceId: "srv-1",
            name: "Precision Haircut",
            duration: 30,
            price: 500,
            appliedSubscriptionId: null,
            appliedCustomerMembershipId: "mem-1",
            membershipCode: "MEM-GOLD",
            membershipDiscountPercentage: 20,
            membershipDiscountAmount: 100,
          },
        ],
        bookingType: "walk_in",
        status: "completed",
        date: "2026-12-10",
        startTime: "10:00",
        pricing: {
          subtotal: 500,
          discount: 100,
          total: 400,
        },
        createdAt: "2026-12-10",
        updatedAt: "2026-12-10",
      },
    ];
  });

  afterEach(() => {
    cleanup();
  });

  it("Quick Bill in ReadyToBillQueue loads appointment into Redux saleBasket and navigates to /billing/sales/new", () => {
    const store = configureStore({
      reducer: { saleBasket: saleBasketReducer },
    });
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <Provider store={store}>
        <QueryClientProvider client={qc}>
          <InvoiceList />
        </QueryClientProvider>
      </Provider>,
    );

    const quickBillBtn = screen.getByRole("button", { name: /Quick Bill/i });
    fireEvent.click(quickBillBtn);

    expect(mockPush).toHaveBeenCalledWith("/billing/sales/new");
    const basket = store.getState().saleBasket;
    expect(basket.appointment?.appointmentId).toBe("apt-qb-1");
    expect(basket.appointmentLines).toHaveLength(1);
    expect(basket.appointmentLines[0].appliedCustomerMembershipId).toBe("mem-1");
    expect(basket.appointmentLines[0].membershipDiscountAmount).toBe(100);
  });

  it("SalesWorkspaceView live-syncs loaded appointment lines when checkoutQueueData updates after benefit cancellation", async () => {
    const store = configureStore({
      reducer: { saleBasket: saleBasketReducer },
    });

    // Preload stale appointment with membership discount into basket
    store.dispatch(
      setBasketAppointment({
        appointmentId: "apt-qb-1",
        appointmentCode: "APT-QB-001",
        customer: { id: "cust-1", name: "Riya Sharma", phone: "9876543210" },
        services: [
          {
            appointmentId: "apt-qb-1",
            appointmentCode: "APT-QB-001",
            serviceId: "srv-1",
            name: "Precision Haircut",
            duration: 30,
            unitPrice: 500,
            quantity: 1,
            isCoveredBySubscription: false,
            appliedSubscriptionId: null,
            subscriptionOptOut: true,
            subscriptionCode: null,
            appliedCustomerMembershipId: "mem-1",
            membershipOptOut: false,
            membershipCode: "MEM-GOLD",
            membershipDiscountAmount: 100,
            membershipDiscountPercentage: 20,
          },
        ],
        existingDraftInvoice: null,
      }),
    );

    // Server checkoutQueue now reflects cancelled membership (discount stripped)
    mockQueueData = [
      {
        ...mockQueueData[0],
        services: [
          {
            serviceId: "srv-1",
            name: "Precision Haircut",
            duration: 30,
            price: 500,
            appliedSubscriptionId: null,
            appliedCustomerMembershipId: null,
            membershipCode: null,
            membershipDiscountPercentage: 0,
            membershipDiscountAmount: 0,
          },
        ],
        pricing: {
          subtotal: 500,
          discount: 0,
          total: 500,
        },
      },
    ];

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <Provider store={store}>
        <QueryClientProvider client={qc}>
          <SalesWorkspaceView />
        </QueryClientProvider>
      </Provider>,
    );

    await waitFor(() => {
      const updatedLine = store.getState().saleBasket.appointmentLines[0];
      expect(updatedLine.appliedCustomerMembershipId).toBeNull();
      expect(updatedLine.membershipDiscountAmount).toBe(0);
    });
  });

  it("AppointmentDetailsDialog POS Checkout hydrates Redux saleBasket and navigates to /billing/sales/new", () => {
    const store = configureStore({
      reducer: { saleBasket: saleBasketReducer },
    });
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const onCloseSpy = vi.fn();

    render(
      <Provider store={store}>
        <QueryClientProvider client={qc}>
          <AppointmentDetailsDialog
            appointment={mockQueueData[0]}
            isOpen={true}
            onClose={onCloseSpy}
            onReschedule={vi.fn()}
            onAssignStaff={vi.fn()}
            onChangeStatus={vi.fn()}
            onDelete={vi.fn()}
            canEdit={true}
            canStatus={true}
            canDelete={false}
          />
        </QueryClientProvider>
      </Provider>,
    );

    const posCheckoutBtn = screen.getByRole("button", { name: /POS Checkout/i });
    fireEvent.click(posCheckoutBtn);

    expect(onCloseSpy).toHaveBeenCalled();
    expect(mockPush).toHaveBeenCalledWith("/billing/sales/new");
    const basket = store.getState().saleBasket;
    expect(basket.appointment?.appointmentId).toBe("apt-qb-1");
    expect(basket.appointmentLines[0].appliedCustomerMembershipId).toBe("mem-1");
    expect(basket.appointmentLines[0].membershipDiscountAmount).toBe(100);
  });

  it("useCancelSubscription and useCancelBeneficiaryMembership invalidate appointment, checkout-queue, customer-benefits, and invoice caches", async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const invalidateSpy = vi.spyOn(qc, "invalidateQueries");

    vi.spyOn(subscriptionsApi, "cancelSubscription").mockResolvedValue({
      isAsync: false,
      status: "completed",
    } as never);
    vi.spyOn(membershipsApi, "cancelBeneficiaryMembership").mockResolvedValue({} as never);

    function TestHarness() {
      const cancelSub = useCancelSubscription();
      const cancelMem = useCancelBeneficiaryMembership();
      return (
        <div>
          <button
            type="button"
            onClick={() =>
              cancelSub.mutate({ id: "sub-1", payload: { reason: "test" } })
            }
          >
            Cancel Sub
          </button>
          <button
            type="button"
            onClick={() =>
              cancelMem.mutate({ id: "mem-1", reason: "test" })
            }
          >
            Cancel Mem
          </button>
        </div>
      );
    }

    render(
      <QueryClientProvider client={qc}>
        <TestHarness />
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByText("Cancel Sub"));
    await waitFor(() => {
      const keys = invalidateSpy.mock.calls.map((c) => JSON.stringify(c[0]?.queryKey));
      expect(keys).toContain('["appointment"]');
      expect(keys).toContain('["checkout-queue"]');
      expect(keys).toContain('["memberships","customer-benefits"]');
      expect(keys).toContain('["invoice"]');
    });

    invalidateSpy.mockClear();

    fireEvent.click(screen.getByText("Cancel Mem"));
    await waitFor(() => {
      const keys = invalidateSpy.mock.calls.map((c) => JSON.stringify(c[0]?.queryKey));
      expect(keys).toContain('["appointment"]');
      expect(keys).toContain('["checkout-queue"]');
      expect(keys).toContain('["memberships","customer-benefits"]');
      expect(keys).toContain('["invoice"]');
    });
  });

  it("useCreateSubscription, useUpdateSubscription, useUpdateMemberBranchAccess, and useRedeemSubscription invalidate appointment, checkout-queue, billing, and membership benefit caches", async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const invalidateSpy = vi.spyOn(qc, "invalidateQueries");
    const { useCreateSubscription: useRealCreateSubscription } = await vi.importActual<
      typeof import("@/features/subscriptions/hooks/useCreateSubscription")
    >("@/features/subscriptions/hooks/useCreateSubscription");

    vi.spyOn(subscriptionsApi, "createSubscription").mockResolvedValue({ id: "sub-new" } as never);
    vi.spyOn(subscriptionsApi, "updateSubscription").mockResolvedValue({ id: "sub-1" } as never);
    vi.spyOn(subscriptionsApi, "updateMemberBranchAccess").mockResolvedValue({ id: "sub-1" } as never);
    vi.spyOn(subscriptionsApi, "redeemSubscription").mockResolvedValue({} as never);

    function LifecycleHarness() {
      const createSub = useRealCreateSubscription();
      const updateSub = useUpdateSubscription();
      const updateBranch = useUpdateMemberBranchAccess();
      const redeemSub = useRedeemSubscription();
      return (
        <div>
          <button type="button" onClick={() => createSub.mutate({} as never)}>
            Create Sub
          </button>
          <button type="button" onClick={() => updateSub.mutate({ id: "sub-1", payload: {} })}>
            Update Sub
          </button>
          <button
            type="button"
            onClick={() =>
              updateBranch.mutate({
                subscriptionId: "sub-1",
                memberCustomerId: "cust-1",
                permittedBranchIds: ["branch-1"],
              })
            }
          >
            Update Branch
          </button>
          <button type="button" onClick={() => redeemSub.mutate({ id: "sub-1", payload: {} as never })}>
            Redeem Sub
          </button>
        </div>
      );
    }

    render(
      <QueryClientProvider client={qc}>
        <LifecycleHarness />
      </QueryClientProvider>,
    );

    for (const label of ["Create Sub", "Update Sub", "Update Branch", "Redeem Sub"]) {
      invalidateSpy.mockClear();
      fireEvent.click(screen.getByText(label));
      await waitFor(() => {
        const keys = invalidateSpy.mock.calls.map((c) => JSON.stringify(c[0]?.queryKey));
        expect(keys).toContain('["appointment"]');
        expect(keys).toContain('["appointments"]');
        expect(keys).toContain('["checkout-queue"]');
        expect(keys).toContain('["billing"]');
        expect(keys).toContain('["memberships","customer-benefits"]');
        expect(keys).toContain('["invoice"]');
      });
    }
  });
});
