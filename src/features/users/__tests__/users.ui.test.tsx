// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import UsersPage from "@/app/(dashboard)/users/page";
import UserForm from "../components/UserForm";
import { useUsers } from "../hooks/useUsers";
import { useAssignableRoles } from "../hooks/useAssignableRoles";
import { useRoles } from "../hooks/useRoles";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { useBranches } from "@/features/branches/hooks/useBranches";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { UserSession } from "@/lib/permissions";

// Mock auth hook
vi.mock("@/features/auth/hooks/useAuth", () => ({
  useAuth: vi.fn(),
}));

// Mock users hooks
vi.mock("../hooks/useUsers", () => ({
  useUsers: vi.fn(),
}));

vi.mock("../hooks/useCreateUser", () => ({
  useCreateUser: vi.fn(() => ({ isPending: false, mutateAsync: vi.fn() })),
}));

vi.mock("../hooks/useUpdateUser", () => ({
  useUpdateUser: vi.fn(() => ({ isPending: false, mutateAsync: vi.fn() })),
}));

vi.mock("../hooks/useUpdateUserStatus", () => ({
  useUpdateUserStatus: vi.fn(() => ({
    isPending: false,
    mutateAsync: vi.fn(),
  })),
}));

vi.mock("../hooks/useRoles", () => ({
  useRoles: vi.fn(() => ({ data: [], isLoading: false })),
}));

vi.mock("../hooks/useAssignableRoles", () => ({
  useAssignableRoles: vi.fn(() => ({ data: [], isLoading: false })),
}));

vi.mock("@/features/branches/hooks/useBranches", () => ({
  useBranches: vi.fn(() => ({ branches: [], isLoading: false })),
}));

// Mock next/navigation
vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
  }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/users",
}));

// Mock branch context with isAllBranchesSelected and currentBranch
vi.mock("@/hooks/useBranchContext", () => ({
  useBranchContext: () => ({
    currentBranchId: "br_1",
    currentBranch: { id: "br_1", name: "Main Branch" },
    isAllBranchesSelected: false,
    getBranchQueryKey: (name: string, keys: unknown[] = []) => [
      name,
      "br_1",
      ...keys,
    ],
  }),
}));

const createWrapper = () => {
  const queryClient = new QueryClient();
  const Wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  Wrapper.displayName = "TestQueryClientWrapper";
  return Wrapper;
};

const createMockAuthReturn = (
  user: UserSession,
  overrides?: Partial<ReturnType<typeof useAuth>>,
): ReturnType<typeof useAuth> => ({
  user,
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
  ...overrides,
});

describe("User Management Directory UI Tests", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    cleanup();

    // Default auth setup: Admin user
    vi.mocked(useAuth).mockReturnValue(
      createMockAuthReturn({
        id: "admin_1",
        name: "Admin User",
        email: "admin@parlour.com",
        role: "Owner",
        permissions: ["users.view", "users.create", "users.update", "roles.view"],
        organizationId: "org_1",
        branchAccess: [],
        hasOrgWideAccess: true,
      }),
    );
  });

  it("renders Denied Access when users.view permission is missing", () => {
    // Override auth mock to remove view permission
    vi.mocked(useAuth).mockReturnValue(
      createMockAuthReturn({
        id: "stylist_1",
        name: "Stylist User",
        email: "stylist@parlour.com",
        role: "Stylist",
        permissions: [],
        organizationId: "org_1",
        branchAccess: [],
      }),
    );

    vi.mocked(useUsers).mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof useUsers>);

    render(<UsersPage />, { wrapper: createWrapper() });

    expect(screen.getByText("Access Denied")).toBeDefined();
    expect(screen.queryByText("User Directory")).toBeNull();
  });

  it("renders a creation-only experience for users.create without users.view", () => {
    vi.mocked(useAuth).mockReturnValue(
      createMockAuthReturn({
        id: "creator_1",
        name: "User Creator",
        email: "creator@parlour.com",
        role: "Staff",
        permissions: ["users.create"],
        organizationId: "org_1",
        branchAccess: [],
      }),
    );

    vi.mocked(useUsers).mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof useUsers>);

    render(<UsersPage />, { wrapper: createWrapper() });

    expect(screen.getByText("Create User")).toBeDefined();
    expect(screen.getByRole("button", { name: "Add User" })).toBeDefined();
    expect(screen.queryByText("User Directory")).toBeNull();
  });

  it("displays loading skeletons when directory is loading", () => {
    vi.mocked(useUsers).mockReturnValue({
      data: undefined,
      isLoading: true,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof useUsers>);

    render(<UsersPage />, { wrapper: createWrapper() });

    expect(screen.getByText("User Directory")).toBeDefined();
    // Tables display animated skeleton lines during loading (1 header + 5 body rows)
    const pulseLines = screen.queryAllByRole("row");

    // The DataTable renders header + 5 skeleton rows = 6 rows
    expect(pulseLines.length).toBe(6);
  });

  it("renders real users and tables after loading succeeds", () => {
    const mockUsersData = {
      data: [
        {
          id: "u10",
          name: "Alice Cooper",
          email: "alice@parlour.com",
          phone: "9876543210",
          role: "Manager",
          organizationId: "org_1",
          hasOrgWideAccess: false,
          branchAccess: [
            { branchId: "br_1", branchName: "Main Branch", isActive: true },
          ],
          isVerified: true,
          isFirstLogin: false,
          status: "active",
          createdAt: "2026-08-01T00:00:00Z",
          updatedAt: "2026-08-01T00:00:00Z",
        },
      ],
      meta: {
        total: 1,
        page: 1,
        limit: 10,
        totalPages: 1,
      },
    };

    vi.mocked(useUsers).mockReturnValue({
      data: mockUsersData,
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof useUsers>);

    render(<UsersPage />, { wrapper: createWrapper() });

    // Desktop table + mobile card both render the name (responsive views)
    expect(screen.getAllByText("Alice Cooper").length).toBeGreaterThan(0);
    expect(screen.getAllByText("alice@parlour.com").length).toBeGreaterThan(0);
  });

  it("renders UserForm with prefilled email and role in edit mode", () => {
    const mockUser = {
      id: "u10",
      name: "Alice Cooper",
      email: "alice@parlour.com",
      phone: "+1234567890",
      role: { id: "role_1", name: "Manager", description: "Manager role" },
      organizationId: "org_1",
      hasOrgWideAccess: false,
      branchAccess: [],
      isVerified: true,
      isFirstLogin: false,
      status: "active" as const,
      createdAt: "2026-08-01T00:00:00Z",
      updatedAt: "2026-08-01T00:00:00Z",
    };

    render(
      <UserForm
        initialUser={mockUser}
        onSubmit={vi.fn()}
        isSubmitting={false}
        onCancel={vi.fn()}
      />,
      { wrapper: createWrapper() },
    );

    const emailInput = screen.getByLabelText(
      /Email Address/i,
    ) as HTMLInputElement;
    const roleSelect = screen.getByLabelText(
      /System Role/i,
    ) as HTMLSelectElement;

    expect(emailInput).toBeDefined();
    expect(emailInput.value).toBe("alice@parlour.com");
    expect(emailInput.disabled).toBe(false);

    expect(roleSelect).toBeDefined();
    expect(roleSelect.disabled).toBe(false);
  });

  it("uses restricted assignable roles for user creation without roles.view", () => {
    vi.mocked(useAuth).mockReturnValue(
      createMockAuthReturn({
        id: "staff_admin_1",
        name: "Staff Admin",
        email: "staff-admin@parlour.com",
        role: "Staff Admin",
        permissions: ["users.create"],
        organizationId: "org_1",
        branchAccess: [],
      }),
    );
    vi.mocked(useAssignableRoles).mockReturnValue({
      data: [
        {
          id: "role_assignable_1",
          name: "Assignable Stylist",
          description: "",
        },
      ],
      isLoading: false,
    } as unknown as ReturnType<typeof useAssignableRoles>);

    render(
      <UserForm
        onSubmit={vi.fn()}
        isSubmitting={false}
        onCancel={vi.fn()}
      />,
      { wrapper: createWrapper() },
    );

    expect(screen.getByRole("option", { name: "Assignable Stylist" })).toBeDefined();
    expect(vi.mocked(useAssignableRoles)).toHaveBeenCalledWith(
      true,
      "users.create",
    );
  });

  it("limits edit-mode role choices to delegable roles and omits an unchanged role on submit", async () => {
    vi.mocked(useAuth).mockReturnValue(
      createMockAuthReturn({
        id: "staff_admin_2",
        name: "Staff Admin",
        email: "staff-admin@parlour.com",
        role: "Staff Admin",
        permissions: ["users.update", "roles.view"],
        organizationId: "org_1",
        branchAccess: [],
      }),
    );
    vi.mocked(useRoles).mockReturnValue({
      data: [
        { id: "role_current", name: "Current Role", description: "" },
        { id: "role_unassignable", name: "Elevated Role", description: "" },
      ],
      isLoading: false,
    } as unknown as ReturnType<typeof useRoles>);
    vi.mocked(useAssignableRoles).mockReturnValue({
      data: [
        { id: "role_assignable", name: "Assignable Role", description: "" },
      ],
      isLoading: false,
    } as unknown as ReturnType<typeof useAssignableRoles>);

    const mockUser = {
      id: "u11",
      name: "Existing User",
      email: "existing@parlour.com",
      phone: "+1234567890",
      role: {
        id: "role_current",
        name: "Current Role",
        description: "",
      },
      organizationId: "org_1",
      hasOrgWideAccess: false,
      branchAccess: [],
      isVerified: true,
      isFirstLogin: false,
      status: "active" as const,
      createdAt: "2026-08-01T00:00:00Z",
      updatedAt: "2026-08-01T00:00:00Z",
    };

    const onSubmit = vi.fn();
    render(
      <UserForm
        initialUser={mockUser}
        onSubmit={onSubmit}
        isSubmitting={false}
        onCancel={vi.fn()}
      />,
      { wrapper: createWrapper() },
    );

    expect(screen.getByRole("option", { name: "Assignable Role" })).toBeDefined();
    expect(
      screen.queryByRole("option", { name: "Elevated Role" }),
    ).toBeNull();
    expect(
      (screen.getByRole("option", {
        name: "Current Role (current; not assignable)",
      }) as HTMLOptionElement).disabled,
    ).toBe(true);
    expect(vi.mocked(useAssignableRoles)).toHaveBeenCalledWith(
      true,
      "users.update",
    );

    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0]).not.toHaveProperty("roleId");
  });

  it("disables organization-wide and unauthorized branch grant controls", () => {
    vi.mocked(useAuth).mockReturnValue(
      createMockAuthReturn({
        id: "branch_manager",
        name: "Branch Manager",
        email: "manager@parlour.com",
        role: "Manager",
        permissions: ["users.create", "users.update"],
        organizationId: "org_1",
        hasOrgWideAccess: false,
        branchAccess: [
          { branchId: "br_allowed", branchName: "Allowed", isActive: true },
        ],
      }),
    );
    vi.mocked(useBranches).mockReturnValue({
      branches: [
        { id: "br_allowed", name: "Allowed", isActive: true },
        { id: "br_denied", name: "Denied", isActive: true },
      ],
      isLoading: false,
    } as unknown as ReturnType<typeof useBranches>);

    render(
      <UserForm
        onSubmit={vi.fn()}
        isSubmitting={false}
        onCancel={vi.fn()}
      />,
      { wrapper: createWrapper() },
    );

    expect(
      (screen.getByLabelText("Grant Organization-Wide Access (All current and future branches)") as HTMLInputElement)
        .disabled,
    ).toBe(true);
    expect(
      (screen.getByLabelText("Allowed") as HTMLInputElement).disabled,
    ).toBe(false);
    expect(
      (screen.getByLabelText("Denied") as HTMLInputElement).disabled,
    ).toBe(true);
  });
});
