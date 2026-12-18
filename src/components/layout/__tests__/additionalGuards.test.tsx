// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import "@testing-library/jest-dom/vitest";
import { render, screen, cleanup, waitFor, fireEvent, act } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { hydrateRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import AuthGuard from "@/components/layout/AuthGuard";
import GuestGuard from "@/components/layout/GuestGuard";
import ActivationGuard from "@/components/layout/ActivationGuard";
import BranchGuard from "@/components/layout/BranchGuard";
import PermissionGate from "@/components/layout/PermissionGate";
import NetworkGuard from "@/components/guards/NetworkGuard";
import UnsavedChangesGuard from "@/components/guards/UnsavedChangesGuard";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { useBranches } from "@/features/branches/hooks/useBranches";
import { useBranchContext } from "@/hooks/useBranchContext";
import { usePathname, useSearchParams } from "next/navigation";
import {
  setActivationToken,
  setPasswordChangeToken,
  clearAllActivationTokens,
} from "@/features/auth/utils/activation-storage";
import type { UserSession } from "@/lib/permissions";

const mockReplace = vi.fn();
const mockPush = vi.fn();
const mockSelectBranch = vi.fn();

vi.mock("@/features/auth/hooks/useAuth", () => ({
  useAuth: vi.fn(),
}));

vi.mock("@/features/branches/hooks/useBranches", () => ({
  useBranches: vi.fn(),
}));

vi.mock("@/hooks/useBranchContext", () => ({
  useBranchContext: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  usePathname: vi.fn(),
  useSearchParams: vi.fn(),
  useRouter: () => ({
    push: mockPush,
    replace: mockReplace,
  }),
}));

const createMockAuth = (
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

function renderWithQuery(ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>,
  );
}

describe("Additional & Hardened Application Guards", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearAllActivationTokens();
    vi.mocked(usePathname).mockReturnValue("/dashboard");
    vi.mocked(useSearchParams).mockReturnValue(
      new URLSearchParams() as ReturnType<typeof useSearchParams>,
    );
  });

  afterEach(() => {
    cleanup();
  });

  describe("AuthGuard transient error resilience", () => {
    it("shows Retry Verification instead of redirecting to /login when session fetch errors", () => {
      vi.mocked(useAuth).mockReturnValue(
        createMockAuth(null, { isError: true }),
      );

      renderWithQuery(
        <AuthGuard>
          <div>Protected Area</div>
        </AuthGuard>,
      );

      expect(screen.getByText(/unable to verify session/i)).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: /retry verification/i }),
      ).toBeInTheDocument();
      expect(mockReplace).not.toHaveBeenCalled();
    });
  });

  describe("GuestGuard", () => {
    it("renders login form when user is unauthenticated", () => {
      vi.mocked(useAuth).mockReturnValue(createMockAuth(null));

      render(
        <GuestGuard>
          <div>Login Form</div>
        </GuestGuard>,
      );

      expect(screen.getByText("Login Form")).toBeInTheDocument();
      expect(mockReplace).not.toHaveBeenCalled();
    });

    it("redirects authenticated users to safe authorized redirect and ignores open-redirect", async () => {
      vi.mocked(useSearchParams).mockReturnValue(
        new URLSearchParams("redirect=//evil.com") as ReturnType<
          typeof useSearchParams
        >,
      );
      vi.mocked(useAuth).mockReturnValue(
        createMockAuth({
          id: "u1",
          name: "Asha",
          email: "asha@salon.com",
          role: "stylist",
          organizationId: "org_1",
          branchAccess: [],
          permissions: ["appointments.view"],
        }),
      );

      render(
        <GuestGuard>
          <div>Login Form</div>
        </GuestGuard>,
      );

      await waitFor(() => {
        expect(mockReplace).toHaveBeenCalledWith("/appointments");
      });
      expect(screen.queryByText("Login Form")).not.toBeInTheDocument();
    });
  });

  describe("ActivationGuard", () => {
    it("redirects to /login when stage token is missing", async () => {
      vi.mocked(useAuth).mockReturnValue(createMockAuth(null));

      render(
        <ActivationGuard stage="otp">
          <div>OTP Screen</div>
        </ActivationGuard>,
      );

      await waitFor(() => {
        expect(mockReplace).toHaveBeenCalledWith("/login");
      });
      expect(screen.queryByText("OTP Screen")).not.toBeInTheDocument();
    });

    it("renders OTP screen when activationToken exists and password screen when passwordChangeToken exists", () => {
      vi.mocked(useAuth).mockReturnValue(createMockAuth(null));
      setActivationToken("act_tok");

      const { unmount } = render(
        <ActivationGuard stage="otp">
          <div>OTP Screen</div>
        </ActivationGuard>,
      );
      expect(screen.getByText("OTP Screen")).toBeInTheDocument();
      unmount();

      setPasswordChangeToken("pwd_tok");
      render(
        <ActivationGuard stage="password">
          <div>Password Screen</div>
        </ActivationGuard>,
      );
      expect(screen.getByText("Password Screen")).toBeInTheDocument();
    });
  });

  describe("BranchGuard", () => {
    const orgAdmin: UserSession = {
      id: "u-admin",
      name: "Admin",
      email: "admin@salon.com",
      role: "admin",
      organizationId: "org_1",
      branchAccess: [],
      hasOrgWideAccess: true,
      permissions: ["billing.checkout"],
    };

    it("blocks users with zero accessible active branches", () => {
      vi.mocked(useAuth).mockReturnValue(createMockAuth(orgAdmin));
      vi.mocked(useBranches).mockReturnValue({
        branches: [],
        organization: null,
        isLoading: false,
        isError: false,
        refetch: vi.fn(),
        isRefetching: false,
        branchPage: 1,
        setBranchPage: vi.fn(),
        branchPageSize: 10,
        setBranchPageSize: vi.fn(),
        totalBranches: 0,
        totalBranchPages: 0,
      });
      vi.mocked(useBranchContext).mockReturnValue({
        currentBranch: null,
        currentBranchId: null,
        availableBranches: [],
        currentOrganization: null,
        isAllBranchesSelected: true,
        branchKey: "all",
        getBranchQueryKey: vi.fn(),
        selectBranch: mockSelectBranch,
        getBranchName: vi.fn(),
      });

      render(
        <BranchGuard>
          <div>POS Screen</div>
        </BranchGuard>,
      );

      expect(screen.getByText(/no active branch assigned/i)).toBeInTheDocument();
      expect(screen.queryByText("POS Screen")).not.toBeInTheDocument();
    });

    it("prompts org-wide users to pick a specific branch when requireSpecificBranch is true", () => {
      vi.mocked(useAuth).mockReturnValue(createMockAuth(orgAdmin));
      vi.mocked(useBranches).mockReturnValue({
        branches: [
          {
            id: "br_1",
            name: "Downtown Flagship",
            organizationId: "org_1",
            isActive: true,
          },
        ],
        organization: null,
        isLoading: false,
        isError: false,
        refetch: vi.fn(),
        isRefetching: false,
        branchPage: 1,
        setBranchPage: vi.fn(),
        branchPageSize: 10,
        setBranchPageSize: vi.fn(),
        totalBranches: 1,
        totalBranchPages: 1,
      });
      vi.mocked(useBranchContext).mockReturnValue({
        currentBranch: null,
        currentBranchId: null,
        availableBranches: [],
        currentOrganization: null,
        isAllBranchesSelected: true,
        branchKey: "all",
        getBranchQueryKey: vi.fn(),
        selectBranch: mockSelectBranch,
        getBranchName: vi.fn(),
      });

      render(
        <BranchGuard requireSpecificBranch>
          <div>POS Screen</div>
        </BranchGuard>,
      );

      expect(screen.getByText(/select a branch to continue/i)).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: /downtown flagship/i }));
      expect(mockSelectBranch).toHaveBeenCalledWith("br_1");
    });

    it("renders children when a valid active branch is selected", () => {
      vi.mocked(useAuth).mockReturnValue(createMockAuth(orgAdmin));
      vi.mocked(useBranches).mockReturnValue({
        branches: [
          {
            id: "br_1",
            name: "Downtown Flagship",
            organizationId: "org_1",
            isActive: true,
          },
        ],
        organization: null,
        isLoading: false,
        isError: false,
        refetch: vi.fn(),
        isRefetching: false,
        branchPage: 1,
        setBranchPage: vi.fn(),
        branchPageSize: 10,
        setBranchPageSize: vi.fn(),
        totalBranches: 1,
        totalBranchPages: 1,
      });
      vi.mocked(useBranchContext).mockReturnValue({
        currentBranch: {
          id: "br_1",
          name: "Downtown Flagship",
          organizationId: "org_1",
          isActive: true,
        },
        currentBranchId: "br_1",
        availableBranches: [],
        currentOrganization: null,
        isAllBranchesSelected: false,
        branchKey: "br_1",
        getBranchQueryKey: vi.fn(),
        selectBranch: mockSelectBranch,
        getBranchName: vi.fn(),
      });

      render(
        <BranchGuard requireSpecificBranch>
          <div>POS Screen</div>
        </BranchGuard>,
      );

      expect(screen.getByText("POS Screen")).toBeInTheDocument();
    });
  });

  describe("PermissionGate multi-mode evaluation", () => {
    const user: UserSession = {
      id: "u-mgr",
      name: "Manager",
      email: "mgr@salon.com",
      role: "manager",
      organizationId: "org_1",
      branchAccess: [{ branchId: "br_1", branchName: "Main", isActive: true }],
      hasOrgWideAccess: false,
      permissions: ["billing.view", "customers.view"],
    };

    it("supports anyOf, allOf, branchId, requireOrgWide, and fails closed", () => {
      vi.mocked(useAuth).mockReturnValue(createMockAuth(user));

      render(
        <div>
          <PermissionGate anyOf={["billing.void", "billing.view"]}>
            <span>Allowed AnyOf</span>
          </PermissionGate>
          <PermissionGate allOf={["billing.view", "billing.void"]}>
            <span>Blocked AllOf</span>
          </PermissionGate>
          <PermissionGate permission="billing.view" branchId="br_1">
            <span>Allowed Branch</span>
          </PermissionGate>
          <PermissionGate permission="billing.view" branchId="br_other">
            <span>Blocked Branch</span>
          </PermissionGate>
          <PermissionGate permission="billing.view" requireOrgWide>
            <span>Blocked OrgWide</span>
          </PermissionGate>
        </div>,
      );

      expect(screen.getByText("Allowed AnyOf")).toBeInTheDocument();
      expect(screen.getByText("Allowed Branch")).toBeInTheDocument();
      expect(screen.queryByText("Blocked AllOf")).not.toBeInTheDocument();
      expect(screen.queryByText("Blocked Branch")).not.toBeInTheDocument();
      expect(screen.queryByText("Blocked OrgWide")).not.toBeInTheDocument();
    });
  });

  describe("NetworkGuard & UnsavedChangesGuard", () => {
    it("displays offline state when browser transitions offline", () => {
      const onlineSpy = vi
        .spyOn(navigator, "onLine", "get")
        .mockReturnValue(true);

      render(
        <NetworkGuard blockWhenOffline>
          <div>Checkout Form</div>
        </NetworkGuard>,
      );

      expect(screen.getByText("Checkout Form")).toBeInTheDocument();

      fireEvent(window, new Event("offline"));
      expect(screen.getByText(/you are currently offline/i)).toBeInTheDocument();
      expect(screen.queryByText("Checkout Form")).not.toBeInTheDocument();

      fireEvent(window, new Event("online"));
      expect(screen.getByText("Checkout Form")).toBeInTheDocument();

      onlineSpy.mockRestore();
    });

    it("hydrates without mismatch even when client starts offline", async () => {
      const consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
      const container = document.createElement("div");
      document.body.appendChild(container);

      const originalNavigator = globalThis.navigator;
      // Simulate server render where navigator.onLine is true (or undefined)
      const ssrHtml = renderToString(
        <NetworkGuard>
          <div>App Content</div>
        </NetworkGuard>,
      );
      container.innerHTML = ssrHtml;

      // Simulate client hydration where navigator.onLine is false
      const onlineSpy = vi
        .spyOn(originalNavigator, "onLine", "get")
        .mockReturnValue(false);

      let root: ReturnType<typeof hydrateRoot> | null = null;
      await act(async () => {
        root = hydrateRoot(
          container,
          <NetworkGuard>
            <div>App Content</div>
          </NetworkGuard>,
        );
      });

      expect(consoleErrorSpy).not.toHaveBeenCalled();
      expect(container.textContent).toContain("Offline");

      await act(async () => {
        root?.unmount();
      });
      container.remove();
      onlineSpy.mockRestore();
      consoleErrorSpy.mockRestore();
    });

    it("registers and cleans up beforeunload handler when UnsavedChangesGuard is active", () => {
      const addSpy = vi.spyOn(window, "addEventListener");
      const removeSpy = vi.spyOn(window, "removeEventListener");

      const { unmount } = render(
        <UnsavedChangesGuard when>
          <div>Dirty Form</div>
        </UnsavedChangesGuard>,
      );

      expect(addSpy).toHaveBeenCalledWith("beforeunload", expect.any(Function));
      unmount();
      expect(removeSpy).toHaveBeenCalledWith(
        "beforeunload",
        expect.any(Function),
      );

      addSpy.mockRestore();
      removeSpy.mockRestore();
    });
  });
});
