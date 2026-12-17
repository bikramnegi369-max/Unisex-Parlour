// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import "@testing-library/jest-dom/vitest";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import saleBasketReducer, {
  addWalkinServiceToBasket,
  addProductToBasket,
  setBasketAppointment,
  toggleWalkinServiceSubscription,
  toggleWalkinServiceMembership,
  toggleProductMembership,
  recalculateSubscriptionCoverage,
} from "@/store/slices/saleBasketSlice";
import { SalesWorkspaceView } from "../components/SalesWorkspaceView";
import { CreateAppointmentDialog } from "@/features/appointments/components/CreateAppointmentDialog";

const mockCreateInvoiceMutateAsync = vi.fn().mockResolvedValue({
  id: "inv-1",
  invoiceNumber: "INV-001",
});

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock("@/hooks/useBranchContext", () => ({
  useBranchContext: () => ({
    currentBranchId: "branch-1",
    currentBranch: { id: "branch-1", name: "Main Branch", timezone: "Asia/Kolkata" },
    availableBranches: [{ id: "branch-1", name: "Main Branch", isActive: true }],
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
      role: "admin",
      permissions: [
        "billing.checkout",
        "billing.view",
        "employees.view",
        "appointments.create",
        "subscriptions.view",
        "subscriptions.redeem",
        "memberships.view",
      ],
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
    onBookingChange,
  }: {
    value: string;
    onChange?: (id: string, obj?: unknown) => void;
    onBookingChange?: (id: string, obj?: unknown) => void;
  }) => (
    <button
      type="button"
      onClick={() =>
        (onBookingChange ?? onChange)?.("cust-1", {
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

vi.mock("@/features/services/hooks/services/useAppointmentBookingServices", () => ({
  useAppointmentBookingServices: () => ({
    data: {
      categories: [
        { id: "cat-hair", name: "Hair", displayOrder: 1 },
        { id: "cat-skin", name: "Skin", displayOrder: 2 },
      ],
      services: [
        {
          id: "svc-haircut",
          _id: "svc-haircut",
          name: "Classic Haircut",
          categoryId: { _id: "cat-hair", name: "Hair" },
          price: 500,
          duration: 30,
          isActive: true,
        },
        {
          id: "svc-facial",
          _id: "svc-facial",
          name: "Gold Facial",
          categoryId: { _id: "cat-skin", name: "Skin" },
          price: 1500,
          duration: 60,
          isActive: true,
        },
      ],
    },
    isLoading: false,
    isFetching: false,
    isSuccess: true,
    isError: false,
  }),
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
    isFetching: false,
    isSuccess: true,
    isError: false,
  }),
}));

vi.mock("@/features/services/hooks/categories/useServiceCategories", () => ({
  useServiceCategories: () => ({
    data: {
      data: [
        { id: "cat-hair", name: "Hair" },
        { id: "cat-skin", name: "Skin" },
      ],
    },
    categories: [
      { id: "cat-hair", name: "Hair" },
      { id: "cat-skin", name: "Skin" },
    ],
    isLoading: false,
  }),
}));

vi.mock("@/features/inventory/hooks/useInventory", () => ({
  useProducts: () => ({
    data: {
      data: [
        {
          id: "prod-1",
          name: "Hair Serum",
          sku: "SKU-1",
          stockUnit: "bottle",
          sellingPrice: 400,
          usageType: "retail_sale",
          status: "active",
        },
      ],
    },
    isLoading: false,
  }),
  useBranchStock: () => ({
    data: { data: [{ productId: "prod-1", onHand: 10, allocated: 0 }] },
    isLoading: false,
  }),
}));

vi.mock("@/features/subscriptions/hooks/useSubscriptions", () => ({
  useSubscriptions: () => ({
    data: {
      data: [
        {
          id: "sub-soon",
          subscriptionCode: "SUB-SOON",
          status: "active",
          endDate: new Date(Date.now() + 5 * 86400000).toISOString(),
          permittedBranchIds: ["branch-1"],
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
          entitlements: [
            {
              serviceId: "svc-haircut",
              remainingQuantity: 2,
              totalQuantity: 4,
              isRedeemable: true,
            },
          ],
        },
        {
          id: "sub-later",
          subscriptionCode: "SUB-LATER",
          status: "active",
          endDate: new Date(Date.now() + 60 * 86400000).toISOString(),
          permittedBranchIds: ["branch-1"],
          members: [
            {
              customerId: "cust-1",
              status: "active",
              entitlements: [
                {
                  serviceId: "svc-haircut",
                  remainingQuantity: 4,
                  totalQuantity: 5,
                  isRedeemable: true,
                },
              ],
            },
          ],
          entitlements: [
            {
              serviceId: "svc-haircut",
              remainingQuantity: 4,
              totalQuantity: 5,
              isRedeemable: true,
            },
          ],
        },
      ],
    },
    isLoading: false,
    refetch: vi.fn(),
  }),
}));

vi.mock("@/features/subscriptions/hooks/useSubscriptionPlans", () => ({
  useSubscriptionPlans: () => ({ data: { data: [] }, isLoading: false }),
}));

vi.mock("@/features/subscriptions/hooks/useCreateSubscription", () => ({
  useCreateSubscription: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

vi.mock("@/features/memberships/hooks/useMemberships", () => ({
  useCustomerActiveBenefits: (customerId: string) => ({
    data: customerId
      ? {
          hasActiveMembership: true,
          membershipId: "mem-1",
          membershipCode: "MEM-VIP-20",
          planSnapshot: {
            name: "VIP 20",
            tier: "Platinum",
            benefits: {
              serviceDiscountPercentage: 20,
              productDiscountPercentage: 15,
              complimentaryPerks: [],
            },
          },
          activeMemberships: [
            {
              membershipId: "mem-1",
              membershipCode: "MEM-VIP-20",
              planSnapshot: {
                name: "VIP 20",
                tier: "Platinum",
                benefits: {
                  serviceDiscountPercentage: 20,
                  productDiscountPercentage: 15,
                  complimentaryPerks: [],
                },
              },
            },
            {
              membershipId: "mem-2",
              membershipCode: "MEM-SILVER-10",
              planSnapshot: {
                name: "Silver 10",
                tier: "Silver",
                benefits: {
                  serviceDiscountPercentage: 10,
                  productDiscountPercentage: 5,
                  complimentaryPerks: [],
                },
              },
            },
          ],
        }
      : null,
    refetch: vi.fn(),
  }),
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
  useCreateInvoice: () => ({
    mutateAsync: mockCreateInvoiceMutateAsync,
    isPending: false,
  }),
}));

vi.mock("@/features/loyalty/hooks/useLoyaltyQueries", () => ({
  useLoyaltyProgram: () => ({ data: null }),
  useRedemptionPreview: () => ({ data: null }),
}));

vi.mock("@/features/appointments/hooks/useAppointmentMutations", () => ({
  useUpdateAppointmentStatus: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

vi.mock("@/features/appointments/hooks/useAppointments", () => ({
  useAppointments: () => ({ data: { data: [] }, isLoading: false }),
}));

vi.mock("@/features/appointments/hooks/useStaffAvailability", () => ({
  useStaffAvailability: () => ({ data: null, isLoading: false }),
}));

vi.mock("@/features/leaves/hooks/useLeaveQueries", () => ({
  useLeaves: () => ({ data: { data: [] }, isLoading: false }),
}));

vi.mock("@/features/settings/hooks/useSettings", () => ({
  useEffectiveSettings: () => ({
    data: {
      appointments: {
        allowWalkIns: { value: true },
        allowAdvanceBookings: { value: true },
      },
    },
  }),
}));

vi.mock("@/features/employees/hooks/useEmployees", () => ({
  useEmployees: () => ({ data: { data: [] }, isLoading: false }),
  useMultipleStaffServices: () => ({ staffServicesMap: {}, isLoading: false }),
}));

vi.mock("@/features/employees/hooks/useEmployeeQueries", () => ({
  useEmployees: () => ({
    data: {
      data: [
        { id: "emp-1", name: "Aarti Stylist", designation: "Stylist", staffCode: "STF-01" },
      ],
    },
    isLoading: false,
    isError: false,
  }),
  useAppointmentBookingStaff: () => ({
    data: [
      { id: "emp-1", name: "Aarti Stylist", designation: "Stylist", staffCode: "STF-01", serviceIds: ["svc-haircut", "svc-facial"] },
    ],
    isLoading: false,
    isError: false,
  }),
}));

describe("Explicit Subscription & Membership Selection / Opt-Out (Frontend)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
  });

  afterEach(() => {
    cleanup();
  });

  it("saleBasketSlice preserves subscriptionOptOut, explicit subscription selection, and appointment opt-out during recalculateSubscriptionCoverage", () => {
    const store = configureStore({
      reducer: { saleBasket: saleBasketReducer },
    });

    store.dispatch(
      setBasketAppointment({
        appointmentId: "apt-1",
        appointmentCode: "APT-001",
        customer: { id: "cust-1", name: "Priya", phone: "+919876543210" },
        services: [
          {
            appointmentId: "apt-1",
            appointmentCode: "APT-001",
            serviceId: "svc-haircut",
            name: "Classic Haircut",
            unitPrice: 500,
            quantity: 1,
            isCoveredBySubscription: false,
            appliedSubscriptionId: null,
            subscriptionOptOut: true,
          },
        ],
      }),
    );

    store.dispatch(
      addWalkinServiceToBasket({
        serviceId: "svc-haircut",
        name: "Classic Haircut",
        unitPrice: 500,
        quantity: 1,
        isCoveredBySubscription: true,
        appliedSubscriptionId: "sub-later",
        subscriptionCode: "SUB-LATER",
      }),
    );

    // Recalculate with sub-soon first and sub-later second
    store.dispatch(
      recalculateSubscriptionCoverage({
        subscriptions: [
          {
            id: "sub-soon",
            subscriptionCode: "SUB-SOON",
            entitlements: [{ serviceId: "svc-haircut", remainingQuantity: 2 }],
          },
          {
            id: "sub-later",
            subscriptionCode: "SUB-LATER",
            entitlements: [{ serviceId: "svc-haircut", remainingQuantity: 4 }],
          },
        ],
      }),
    );

    let state = store.getState().saleBasket;
    // Appointment opt-out must stay opted out
    expect(state.appointmentLines[0].isCoveredBySubscription).toBe(false);
    expect(state.appointmentLines[0].appliedSubscriptionId).toBeNull();
    // Walkin explicit selection sub-later must be preserved (NOT overwritten by sub-soon)
    expect(state.walkinServiceLines[0].appliedSubscriptionId).toBe("sub-later");

    // Now opt out on walkin service
    store.dispatch(
      toggleWalkinServiceSubscription({
        serviceId: "svc-haircut",
        isCovered: false,
      }),
    );
    store.dispatch(
      recalculateSubscriptionCoverage({
        subscriptions: [
          {
            id: "sub-soon",
            subscriptionCode: "SUB-SOON",
            entitlements: [{ serviceId: "svc-haircut", remainingQuantity: 2 }],
          },
        ],
      }),
    );

    state = store.getState().saleBasket;
    expect(state.walkinServiceLines[0].subscriptionOptOut).toBe(true);
    expect(state.walkinServiceLines[0].isCoveredBySubscription).toBe(false);
    expect(state.walkinServiceLines[0].appliedSubscriptionId).toBeNull();

    // Membership toggles on walkin service & product
    store.dispatch(
      addProductToBasket({
        productId: "prod-1",
        name: "Hair Serum",
        unitPrice: 400,
        quantity: 1,
      }),
    );
    store.dispatch(
      toggleWalkinServiceMembership({
        serviceId: "svc-haircut",
        membershipOptOut: true,
      }),
    );
    store.dispatch(
      toggleProductMembership({
        productId: "prod-1",
        membershipOptOut: false,
        appliedCustomerMembershipId: "mem-2",
      }),
    );

    state = store.getState().saleBasket;
    expect(state.walkinServiceLines[0].membershipOptOut).toBe(true);
    expect(state.productLines[0].appliedCustomerMembershipId).toBe("mem-2");
  });

  it("SalesWorkspaceView allows choosing/opting-out subscription and membership in basket and sends explicit null/ID in checkout payload", async () => {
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

    fireEvent.click(screen.getByRole("button", { name: "Select Priya" }));

    // Add Walk-in Haircut (covered by sub-soon / sub-later)
    fireEvent.click(screen.getByRole("button", { name: /Walk-in Services/i }));
    const addServiceBtns = screen.getAllByRole("button", { name: /^Add$/i });
    fireEvent.click(addServiceBtns[0]);

    // Opt out of subscription via basket dropdown
    const subSelect = screen.getByLabelText("Subscription for Classic Haircut");
    fireEvent.change(subSelect, { target: { value: "" } });

    // Now membership dropdown appears on uncovered Classic Haircut -> pick Silver 10 (mem-2)
    const memSelect = screen.getByLabelText("Membership for Classic Haircut");
    fireEvent.change(memSelect, { target: { value: "mem-2" } });

    // Switch to Products and add Hair Serum -> opt out of membership
    fireEvent.click(screen.getByRole("button", { name: /Retail Products/i }));
    fireEvent.click(screen.getByRole("button", { name: /^Add$/i }));
    const prodMemSelect = screen.getByLabelText("Membership for Hair Serum");
    fireEvent.change(prodMemSelect, { target: { value: "" } });

    // Submit checkout
    fireEvent.click(screen.getByRole("button", { name: /Review & Create Invoice/i }));

    await waitFor(() => {
      expect(mockCreateInvoiceMutateAsync).toHaveBeenCalledTimes(1);
    });

    const sentPayload = mockCreateInvoiceMutateAsync.mock.calls[0][0];
    expect(sentPayload.serviceLines[0]).toMatchObject({
      serviceId: "svc-haircut",
      appliedSubscriptionId: null,
      appliedCustomerMembershipId: "mem-2",
    });
    expect(sentPayload.productLines[0]).toMatchObject({
      productId: "prod-1",
      appliedCustomerMembershipId: null,
    });
  });

  it("CreateAppointmentDialog preserves explicit subscription opt-out (null), explicit subscription choice, and explicit membership choice/opt-out on submit", async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const onSubmit = vi.fn().mockResolvedValue(undefined);

    render(
      <QueryClientProvider client={queryClient}>
        <CreateAppointmentDialog
          isOpen={true}
          onClose={vi.fn()}
          onSubmit={onSubmit}
          isLoading={false}
        />
      </QueryClientProvider>,
    );

    // Select customer
    fireEvent.click(screen.getByRole("button", { name: "Select Priya" }));

    // Expand Hair & Skin category accordions and select Classic Haircut & Gold Facial
    fireEvent.click(screen.getByRole("button", { name: "Toggle category Hair" }));
    fireEvent.click(screen.getByText("Classic Haircut"));
    fireEvent.click(screen.getByRole("button", { name: "Toggle category Skin" }));
    fireEvent.click(screen.getByText("Gold Facial"));

    // For Classic Haircut: opt out of subscription ("") -> should then show membership selector; opt out of membership ("") too!
    const selects = screen.getAllByRole("combobox");
    // Find the subscription select containing "No Plan (Standard Billing)"
    const haircutSubSelect = selects.find((el) =>
      Array.from((el as HTMLSelectElement).options).some((opt) =>
        opt.text.includes("No Plan (Standard Billing)"),
      ),
    ) as HTMLSelectElement;
    expect(haircutSubSelect).toBeDefined();
    fireEvent.change(haircutSubSelect, { target: { value: "" } });

    // Find membership selects containing "No Membership (Standard Billing)"
    const memSelects = screen
      .getAllByRole("combobox")
      .filter((el) =>
        Array.from((el as HTMLSelectElement).options).some((opt) =>
          opt.text.includes("No Membership (Standard Billing)"),
        ),
      ) as HTMLSelectElement[];
    expect(memSelects.length).toBe(2);

    // Haircut: opt out of membership (""); Facial: pick mem-2
    fireEvent.change(memSelects[0], { target: { value: "" } });
    fireEvent.change(memSelects[1], { target: { value: "mem-2" } });

    // Submit form
    fireEvent.click(screen.getByRole("button", { name: /Book Appointment/i }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledTimes(1);
    });

    const payload = onSubmit.mock.calls[0][0];
    expect(payload.services[0]).toMatchObject({
      serviceId: "svc-haircut",
      appliedSubscriptionId: null,
      appliedCustomerMembershipId: null,
    });
    expect(payload.services[1]).toMatchObject({
      serviceId: "svc-facial",
      appliedSubscriptionId: null,
      appliedCustomerMembershipId: "mem-2",
    });
  });
});
