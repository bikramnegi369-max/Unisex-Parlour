// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import "@testing-library/jest-dom/vitest";
import { render, screen, cleanup, waitFor } from "@testing-library/react";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import uiReducer from "@/store/slices/uiSlice";
import branchReducer from "@/store/slices/branchSlice";
import DashboardLayout from "@/app/(dashboard)/layout";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { usePathname } from "next/navigation";
import type { UserSession } from "@/lib/permissions";

const mockReplace = vi.fn();
const mockPush = vi.fn();

vi.mock("@/features/auth/hooks/useAuth", () => ({
  useAuth: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  usePathname: vi.fn(),
  useRouter: () => ({
    push: mockPush,
    replace: mockReplace,
  }),
}));

vi.mock("@/features/branches/hooks/useBranches", () => ({
  useBranches: () => ({
    branches: [],
    organization: null,
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
    isRefetching: false,
  }),
}));

vi.mock("@/features/settings/hooks/useSettings", () => ({
  useOrganizationSettings: () => ({ data: null }),
  useEffectiveSettings: () => ({ data: null }),
}));

vi.mock("@/features/notifications/hooks/useNotifications", () => ({
  useInfiniteNotificationInbox: () => ({
    data: { pages: [{ data: [], unreadCount: 0 }] },
    isLoading: false,
    isError: false,
    isSuccess: false,
    hasNextPage: false,
    isFetchingNextPage: false,
    isFetchNextPageError: false,
    fetchNextPage: vi.fn(),
    refetch: vi.fn(),
  }),
  useMarkInboxItemRead: () => ({ mutate: vi.fn(), isPending: false }),
  useMarkAllInboxRead: () => ({ mutate: vi.fn(), isPending: false }),
}));

Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: vi.fn().mockImplementation((query) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })),
});

const createMockAuthReturn = (
  user: UserSession | null,
  overrides: Partial<ReturnType<typeof useAuth>> = {},
) =>
  ({
    user,
    isAuthenticated: Boolean(user),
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
    ...overrides,
  }) as ReturnType<typeof useAuth>;

function renderDashboardLayout(children: React.ReactNode) {
  const store = configureStore({
    reducer: {
      ui: uiReducer,
      branch: branchReducer,
    },
  });
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <Provider store={store}>
      <QueryClientProvider client={queryClient}>
        <DashboardLayout>{children}</DashboardLayout>
      </QueryClientProvider>
    </Provider>,
  );
}

describe("DashboardLayout Auth & In-Shell RBAC Guards", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it("redirects unauthenticated users to /login with redirect query and hides the shell", async () => {
    vi.mocked(usePathname).mockReturnValue("/dashboard");
    vi.mocked(useAuth).mockReturnValue(createMockAuthReturn(null));

    renderDashboardLayout(<div>Dashboard Content</div>);

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith(
        "/login?redirect=%2Fdashboard",
      );
    });
    expect(screen.queryByText("Dashboard Content")).not.toBeInTheDocument();
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
  });

  it("keeps Sidebar and Header visible and renders in-shell Access Denied with smart fallback when user lacks dashboard.view", () => {
    vi.mocked(usePathname).mockReturnValue("/dashboard");
    vi.mocked(useAuth).mockReturnValue(
      createMockAuthReturn({
        id: "u-stylist",
        name: "Asha Stylist",
        email: "asha@salon.com",
        role: "stylist",
        organizationId: "org_1",
        branchAccess: [],
        permissions: ["appointments.view"],
      }),
    );

    renderDashboardLayout(<div>Dashboard Content</div>);

    // Protected content must not render
    expect(screen.queryByText("Dashboard Content")).not.toBeInTheDocument();

    // Sidebar navigation & permitted link must remain visible
    expect(screen.getByRole("navigation")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /^appointments$/i }),
    ).toHaveAttribute("href", "/appointments");

    // Header user info must remain visible
    expect(screen.getByText("Asha Stylist")).toBeInTheDocument();

    // Access Denied renders inside main with a valid fallback button (not /dashboard)
    expect(screen.getByText("Access Denied")).toBeInTheDocument();
    const fallbackLink = screen.getByRole("link", {
      name: /go to appointments/i,
    });
    expect(fallbackLink).toHaveAttribute("href", "/appointments");
  });

  it("handles users with zero permissions gracefully without rendering a broken Back to Dashboard button", () => {
    vi.mocked(usePathname).mockReturnValue("/dashboard");
    vi.mocked(useAuth).mockReturnValue(
      createMockAuthReturn({
        id: "u-empty",
        name: "New Hire",
        email: "newhire@salon.com",
        role: "unassigned",
        organizationId: "org_1",
        branchAccess: [],
        permissions: [],
      }),
    );

    renderDashboardLayout(<div>Dashboard Content</div>);

    expect(screen.getByText("Access Denied")).toBeInTheDocument();
    expect(
      screen.getByText(/no modules available for your role/i),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /dashboard/i }),
    ).not.toBeInTheDocument();
  });

  it("renders page children normally when user has dashboard.view", () => {
    vi.mocked(usePathname).mockReturnValue("/dashboard");
    vi.mocked(useAuth).mockReturnValue(
      createMockAuthReturn({
        id: "u-admin",
        name: "Salon Admin",
        email: "admin@salon.com",
        role: "admin",
        organizationId: "org_1",
        branchAccess: [],
        permissions: ["dashboard.view"],
      }),
    );

    renderDashboardLayout(<div>Dashboard Content</div>);

    expect(screen.getByText("Dashboard Content")).toBeInTheDocument();
    expect(screen.queryByText("Access Denied")).not.toBeInTheDocument();
  });

  it("links Breadcrumbs Home to the user's resolved default route instead of /dashboard", () => {
    vi.mocked(usePathname).mockReturnValue("/leaves/lv-123");
    vi.mocked(useAuth).mockReturnValue(
      createMockAuthReturn({
        id: "u-stylist",
        name: "Asha Stylist",
        email: "asha@salon.com",
        role: "stylist",
        organizationId: "org_1",
        branchAccess: [],
        permissions: ["appointments.view", "employees.leaves.view"],
      }),
    );

    renderDashboardLayout(<div>Leave Detail</div>);

    expect(screen.getByText("Leave Detail")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /home/i })).toHaveAttribute(
      "href",
      "/appointments",
    );
  });
});
