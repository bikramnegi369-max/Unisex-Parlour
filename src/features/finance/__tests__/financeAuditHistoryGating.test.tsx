// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, renderHook, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import FinanceNavigation from "../components/FinanceNavigation";
import FinanceDashboardView from "../components/FinanceDashboardView";
import { useFinanceAuditHistory } from "../hooks/useFinanceAuditHistory";
import { financeApi } from "../api/finance.api";
import { useAuth } from "@/features/auth/hooks/useAuth";
import type { PermissionType } from "@/lib/permissions";

vi.mock("@/features/auth/hooks/useAuth", () => ({
  useAuth: vi.fn(),
}));

vi.mock("@/hooks/useBranchContext", () => ({
  useBranchContext: () => ({
    currentBranch: { id: "branch-1", name: "Main Branch" },
    currentBranchId: "branch-1",
    isAllBranchesSelected: false,
    getBranchQueryKey: (base: string, extra: unknown[] = []) => [base, "branch-1", ...extra],
  }),
}));

vi.mock("../api/finance.api", () => ({
  financeApi: {
    getAuditHistory: vi.fn().mockResolvedValue({ items: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 1 } }),
    getFinancialAlerts: vi.fn().mockResolvedValue({ alerts: [] }),
  },
}));

const createWrapper = () => {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return function Wrapper({ children }: { children: React.ReactNode }) {
    return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
  };
};

const mockUserWithPerms = (permissions: PermissionType[]) => {
  vi.mocked(useAuth).mockReturnValue({
    user: {
      id: "u1",
      name: "Test User",
      email: "test@example.com",
      role: "custom",
      permissions,
      organizationId: "org-1",
      branchAccess: [],
    },
    isAuthenticated: true,
    isLoading: false,
    isError: false,
    login: vi.fn() as ReturnType<typeof useAuth>["login"],
    isLoggingIn: false,
    logout: vi.fn(),
    isLoggingOut: false,
    sendOtp: vi.fn() as ReturnType<typeof useAuth>["sendOtp"],
    isSendingOtp: false,
    verifyOtp: vi.fn() as ReturnType<typeof useAuth>["verifyOtp"],
    isVerifyingOtp: false,
    activateChangePassword: vi.fn() as ReturnType<typeof useAuth>["activateChangePassword"],
    isActivatingChangePassword: false,
    forgotPassword: vi.fn(),
    isRequestingPasswordReset: false,
    resetPassword: vi.fn(),
    isResettingPassword: false,
  });
};

describe("Finance Audit History Permission Gating", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    cleanup();
  });

  it("1. exposes Audit History tab and enables query for user with finance.audit.view", () => {
    mockUserWithPerms(["finance.audit.view"]);
    render(
      <FinanceNavigation activeTab="audit" onSelectTab={vi.fn()} />,
      { wrapper: createWrapper() },
    );
    expect(screen.getByRole("button", { name: /Audit History/i })).toBeTruthy();

    renderHook(() => useFinanceAuditHistory({ page: 1 }), { wrapper: createWrapper() });
    expect(financeApi.getAuditHistory).toHaveBeenCalledTimes(1);
  });

  it("2. hides Audit History tab and disables query for user with logs.view only", () => {
    mockUserWithPerms(["logs.view"]);
    render(
      <FinanceDashboardView />,
      { wrapper: createWrapper() },
    );
    expect(screen.queryByRole("button", { name: /Audit History/i })).toBeNull();
    expect(screen.getByText(/Access Denied/i)).toBeTruthy();

    renderHook(() => useFinanceAuditHistory({ page: 1 }), { wrapper: createWrapper() });
    expect(financeApi.getAuditHistory).not.toHaveBeenCalled();
  });

  it("3. hides Audit History tab and disables query when user has neither finance.audit.view nor logs.view", () => {
    mockUserWithPerms(["finance.view"]);
    render(
      <FinanceNavigation activeTab="overview" onSelectTab={vi.fn()} />,
      { wrapper: createWrapper() },
    );
    expect(screen.queryByRole("button", { name: /Audit History/i })).toBeNull();

    renderHook(() => useFinanceAuditHistory({ page: 1 }), { wrapper: createWrapper() });
    expect(financeApi.getAuditHistory).not.toHaveBeenCalled();
  });

  it("4. exposes Audit History tab and enables query when user has both finance.audit.view and logs.view", () => {
    mockUserWithPerms(["finance.audit.view", "logs.view"]);
    render(
      <FinanceNavigation activeTab="audit" onSelectTab={vi.fn()} />,
      { wrapper: createWrapper() },
    );
    expect(screen.getByRole("button", { name: /Audit History/i })).toBeTruthy();

    renderHook(() => useFinanceAuditHistory({ page: 1 }), { wrapper: createWrapper() });
    expect(financeApi.getAuditHistory).toHaveBeenCalledTimes(1);
  });
});
