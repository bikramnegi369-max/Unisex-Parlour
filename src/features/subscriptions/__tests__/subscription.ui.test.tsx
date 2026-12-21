// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { SubscriptionList } from "../components/SubscriptionList";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useAuth } from "@/features/auth/hooks/useAuth";
import * as subApiModule from "../api/subscriptions.api";
import { subscriptionPlansApi } from "../api/plans.api";
import type { UserSession } from "@/lib/permissions";
import type { PaginatedResponse } from "@/types/api.types";
import type { Subscription } from "../types/subscription.types";
import type { SubscriptionPlanListResponse } from "../types/plan.types";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/subscriptions",
}));

vi.mock("@/features/auth/hooks/useAuth", () => ({
  useAuth: vi.fn(() => ({
    user: {
      id: "usr_1",
      name: "Admin User",
      role: "admin",
      permissions: ["subscriptions.create", "subscriptions.manage", "subscriptions.cancel", "subscriptions.rebill"],
      hasOrgWideAccess: true,
      branchAccess: [],
    },
    isAuthenticated: true,
    isLoading: false,
    isError: false,
    login: vi.fn(),
    isLoggingIn: false,
    logout: vi.fn(),
    isLoggingOut: false,
    sendOtp: vi.fn(),
    isSendingOtp: false,
    verifyOtp: vi.fn(),
    isVerifyingOtp: false,
    activateChangePassword: vi.fn(),
    isActivatingChangePassword: false,
    forgotPassword: vi.fn(),
    isRequestingPasswordReset: false,
    resetPassword: vi.fn(),
    isResettingPassword: false,
  })),
}));

vi.mock("@/hooks/useBranchContext", () => ({
  useBranchContext: () => ({
    getBranchName: vi.fn((id: string) => `Branch ${id}`),
    currentBranch: null,
    currentBranchId: null,
    availableBranches: [],
    isAllBranchesSelected: true,
    getBranchQueryKey: vi.fn((entity: string, keys: unknown[] = []) => [
      entity,
      { scope: "organization" },
      ...keys,
    ]),
  }),
}));

vi.mock("../api/subscriptions.api", () => ({
  getSubscriptions: vi.fn(),
  getSubscriptionById: vi.fn(),
  createSubscription: vi.fn(),
  renewSubscription: vi.fn(),
  updateSubscription: vi.fn(),
  cancelSubscription: vi.fn(),
}));

vi.mock("../api/plans.api", () => ({
  subscriptionPlansApi: {
    getPlans: vi.fn(),
    getPlanById: vi.fn(),
    createPlan: vi.fn(),
    updatePlan: vi.fn(),
    deletePlan: vi.fn(),
  },
}));

const mockUser: UserSession = {
  id: "usr_admin",
  name: "Admin User",
  email: "admin@example.com",
  role: "Manager",
  permissions: [
    "subscriptions.view",
    "subscriptions.sell",
    "subscriptions.configure",
    "subscriptions.redeem",
  ],
  organizationId: "org_1",
  branchAccess: [],
};

const createMockPaginatedResponse = <T,>(data: T[]): PaginatedResponse<T> => ({
  success: true,
  status: "success",
  data,
  meta: { total: data.length, page: 1, limit: 10, totalPages: 1 },
});

describe("SubscriptionList UI Banner Refresh Functionality", () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    vi.clearAllMocks();
    cleanup();
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
      },
    });

    vi.mocked(useAuth).mockReturnValue({
      user: mockUser,
      isAuthenticated: true,
      isLoading: false,
      isError: false,
      login: vi.fn(),
      isLoggingIn: false,
      logout: vi.fn(),
      isLoggingOut: false,
      sendOtp: vi.fn(),
      isSendingOtp: false,
      verifyOtp: vi.fn(),
      isVerifyingOtp: false,
      activateChangePassword: vi.fn(),
      isActivatingChangePassword: false,
    forgotPassword: vi.fn(),
    isRequestingPasswordReset: false,
    resetPassword: vi.fn(),
    isResettingPassword: false,
    });

    vi.mocked(subApiModule.getSubscriptions).mockResolvedValue(
      createMockPaginatedResponse([])
    );

    vi.mocked(subscriptionPlansApi.getPlans).mockResolvedValue(
      createMockPaginatedResponse([])
    );
  });

  it("renders Refresh Subscriptions button when subscriptions tab is active and calls refetch", async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <SubscriptionList />
      </QueryClientProvider>
    );

    const refreshBtn = await screen.findByRole("button", {
      name: /Refresh Subscriptions/i,
    });
    expect(refreshBtn).toBeDefined();

    fireEvent.click(refreshBtn);

    await waitFor(() => {
      expect(subApiModule.getSubscriptions).toHaveBeenCalled();
    });
  });

  it("switches to Refresh Plans button when Plan Templates Catalog tab is active and calls refetchPlans", async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <SubscriptionList />
      </QueryClientProvider>
    );

    // Switch tab to plans catalog
    const tabButtons = screen.getAllByRole("button", {
      name: /Plan Templates Catalog/i,
    });
    fireEvent.click(tabButtons[0]);

    const refreshPlansBtn = await screen.findByRole("button", {
      name: /Refresh Plans/i,
    });
    expect(refreshPlansBtn).toBeDefined();

    fireEvent.click(refreshPlansBtn);

    await waitFor(() => {
      expect(subscriptionPlansApi.getPlans).toHaveBeenCalled();
    });
  });

  it("renders shimmer skeleton (.animate-pulse) when subscriptions query is loading", async () => {
    let resolveSub!: (val: PaginatedResponse<Subscription>) => void;
    vi.mocked(subApiModule.getSubscriptions).mockReturnValueOnce(
      new Promise((res) => {
        resolveSub = res;
      })
    );

    const { container } = render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <SubscriptionList />
      </QueryClientProvider>
    );

    expect(container.querySelectorAll(".animate-pulse").length).toBeGreaterThan(0);
    resolveSub(createMockPaginatedResponse([]));
    await waitFor(() => {
      expect(subApiModule.getSubscriptions).toHaveBeenCalled();
    });
  });

  it("renders shimmer skeleton (.animate-pulse) when plan templates catalog query is loading", async () => {
    let resolvePlans!: (val: SubscriptionPlanListResponse) => void;
    vi.mocked(subscriptionPlansApi.getPlans).mockReturnValueOnce(
      new Promise((res) => {
        resolvePlans = res;
      })
    );

    const { container } = render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <SubscriptionList />
      </QueryClientProvider>
    );

    const tabButtons = screen.getAllByRole("button", {
      name: /Plan Templates Catalog/i,
    });
    fireEvent.click(tabButtons[0]);

    expect(container.querySelectorAll(".animate-pulse").length).toBeGreaterThan(0);
    resolvePlans(createMockPaginatedResponse([]));
    await waitFor(() => {
      expect(subscriptionPlansApi.getPlans).toHaveBeenCalled();
    });
  });

  it("shows shimmer loading when clicking Refresh Subscriptions button", async () => {
    let resolveSub!: (val: PaginatedResponse<Subscription>) => void;
    vi.mocked(subApiModule.getSubscriptions).mockResolvedValueOnce(
      createMockPaginatedResponse([])
    );

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { container } = render(
      <QueryClientProvider client={client}>
        <SubscriptionList />
      </QueryClientProvider>
    );

    const refreshBtn = await screen.findByRole("button", {
      name: /Refresh Subscriptions/i,
    });

    vi.mocked(subApiModule.getSubscriptions).mockReturnValueOnce(
      new Promise((res) => {
        resolveSub = res;
      })
    );

    fireEvent.click(refreshBtn);

    expect(container.querySelectorAll(".animate-pulse").length).toBeGreaterThan(0);
    resolveSub(createMockPaginatedResponse([]));
  });

  it("shows shimmer loading when clicking Refresh Plans button", async () => {
    let resolvePlans!: (val: SubscriptionPlanListResponse) => void;
    vi.mocked(subscriptionPlansApi.getPlans).mockResolvedValueOnce(
      createMockPaginatedResponse([])
    );

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { container } = render(
      <QueryClientProvider client={client}>
        <SubscriptionList />
      </QueryClientProvider>
    );

    const tabButtons = screen.getAllByRole("button", {
      name: /Plan Templates Catalog/i,
    });
    fireEvent.click(tabButtons[0]);

    const refreshBtn = await screen.findByRole("button", {
      name: /Refresh Plans/i,
    });

    vi.mocked(subscriptionPlansApi.getPlans).mockReturnValueOnce(
      new Promise((res) => {
        resolvePlans = res;
      })
    );

    fireEvent.click(refreshBtn);

    expect(container.querySelectorAll(".animate-pulse").length).toBeGreaterThan(0);
    resolvePlans(createMockPaginatedResponse([]));
  });

  it("disables Sell Subscription button when All Branches is active", async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <SubscriptionList />
      </QueryClientProvider>
    );

    const headerSellBtn = await screen.findByRole("button", {
      name: /Sell Subscription/i,
    });
    fireEvent.click(headerSellBtn);

    // After clicking, dialog is open. Find all "Sell Subscription" buttons; the dialog submit button is disabled
    const sellButtons = await screen.findAllByRole("button", {
      name: /Sell Subscription/i,
    });
    expect(sellButtons.length).toBeGreaterThan(1);
    const modalSubmitBtn = sellButtons[sellButtons.length - 1];
    expect(modalSubmitBtn.hasAttribute("disabled")).toBe(true);

    // Notice banner is shown
    expect(screen.getByText(/Active Selling Branch Required/i)).toBeDefined();
  });

  it("disables Renew Subscription submit button and displays missing branch notice when All Branches is active", async () => {
    const mockSubToRenew: Subscription = {
      id: "sub_renew_test",
      subscriptionCode: "SUB-REN-100",
      organizationId: "org_1",
      customerId: "cust_1",
      price: 2500,
      status: "active",
      permittedBranchIds: [],
      entitlements: [],
      startDate: "2026-01-01",
      endDate: "2026-07-01",
      createdAt: "2026-01-01T00:00:00Z",
      updatedAt: "2026-01-01T00:00:00Z",
    };

    const { RenewSubscriptionDialog } = await import(
      "../components/RenewSubscriptionDialog"
    );

    render(
      <QueryClientProvider client={queryClient}>
        <RenewSubscriptionDialog
          subscription={mockSubToRenew}
          isOpen={true}
          onClose={vi.fn()}
          onSubmit={vi.fn()}
          isLoading={false}
        />
      </QueryClientProvider>
    );

    // Active Selling Branch Required notice is displayed
    expect(screen.getByText(/Active Selling Branch Required/i)).toBeDefined();

    // Submit button is disabled
    const submitBtn = screen.getByRole("button", {
      name: /Renew Subscription/i,
    });
    expect(submitBtn.hasAttribute("disabled")).toBe(true);
  });

  it("derives active selling branch from prop branchId when supplied (e.g. appointment creation context)", async () => {
    const { CreateSubscriptionDialog } = await import(
      "../components/CreateSubscriptionDialog"
    );

    render(
      <QueryClientProvider client={queryClient}>
        <CreateSubscriptionDialog
          isOpen={true}
          onClose={vi.fn()}
          onSubmit={vi.fn()}
          isLoading={false}
          branchId="branch_apt_456"
        />
      </QueryClientProvider>
    );

    // Active Selling Branch Required notice should NOT be displayed because contextual branch is provided
    expect(screen.queryByText(/Active Selling Branch Required/i)).toBeNull();

    // Selling branch indicator displays the contextual branch
    expect(screen.getByText(/Selling Branch:/i)).toBeDefined();

    // The submit button is NOT disabled by branch check
    const sellBtn = screen.getByRole("button", {
      name: /Sell Subscription/i,
    });
    expect(sellBtn.hasAttribute("disabled")).toBe(false);
  });
});
