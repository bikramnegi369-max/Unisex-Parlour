// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import RolesPage from "@/app/(dashboard)/roles/page";
import { useAuth } from "@/features/auth/hooks/useAuth";
import * as rolesApiModule from "@/features/roles/api/roles.api";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { UserSession } from "@/lib/permissions";

vi.mock("@/features/auth/hooks/useAuth", () => ({
  useAuth: vi.fn(),
}));

vi.mock("@/features/roles/api/roles.api");

const createTestQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });

const mockAuthorizedUser: UserSession = {
  id: "usr_admin",
  name: "Admin User",
  email: "admin@parlour.com",
  role: "Manager",
  permissions: ["roles.view", "roles.create", "roles.update", "roles.delete"],
  organizationId: "org_1",
  branchAccess: [],
};

const mockReadOnlyUser: UserSession = {
  id: "usr_read",
  name: "Read Only User",
  email: "readonly@parlour.com",
  role: "Receptionist",
  permissions: ["roles.view"],
  organizationId: "org_1",
  branchAccess: [],
};

const mockRoles = [
  { id: "role_1", name: "Manager", isSystem: true, permissions: ["customers.view"] },
  { id: "role_2", name: "Custom Stylist", isSystem: false, permissions: ["services.view", "customers.edit"] },
];

const mockPermissions = [
  { id: "p1", key: "customers.view", name: "View Customers", module: "Customers" },
  { id: "p2", key: "services.view", name: "View Services", module: "Services" },
  { id: "p3", key: "customers.edit", name: "Edit Customers", module: "Customers" },
  { id: "p4", key: "customers.update", name: "Update Customers", module: "Customers" },
];

const mockPaginatedPermissions = {
  data: mockPermissions,
  meta: {
    total: 2,
    page: 1,
    limit: 10,
    totalPages: 1,
  },
};

describe("Roles Feature UI & RBAC Authorization", () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    queryClient = createTestQueryClient();
    vi.clearAllMocks();
    cleanup();

    vi.spyOn(rolesApiModule, "getRoles").mockResolvedValue(mockRoles);
    vi.spyOn(rolesApiModule, "getPermissions").mockResolvedValue(mockPaginatedPermissions);
    vi.spyOn(rolesApiModule, "getPermissionModules").mockResolvedValue(["Appointments", "Billing & POS", "Customers"]);
    vi.spyOn(rolesApiModule, "getPermissionRelationshipCatalog").mockResolvedValue({
      relationshipsByPermission: {},
      permissionsIndex: {},
    });
    vi.spyOn(rolesApiModule, "deleteRole").mockResolvedValue(undefined);
    vi.spyOn(rolesApiModule, "updateRolePermissions").mockResolvedValue({
      ...mockRoles[1],
      permissions: ["services.view"],
    });
  });

  it("renders roles page for user with roles.view permission", async () => {
    vi.mocked(useAuth).mockReturnValue({
      user: mockAuthorizedUser,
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

    render(
      <QueryClientProvider client={queryClient}>
        <RolesPage />
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(screen.getAllByText("Manager").length).toBeGreaterThan(0);
      expect(screen.getAllByText("Custom Stylist").length).toBeGreaterThan(0);
    });
  });

  it("renders Refresh Roles sync button in header banner and executes refresh flow", async () => {
    vi.mocked(useAuth).mockReturnValue({
      user: mockAuthorizedUser,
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

    render(
      <QueryClientProvider client={queryClient}>
        <RolesPage />
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Refresh Roles/i })).toBeDefined();
    });

    const refreshBtn = screen.getByRole("button", { name: /Refresh Roles/i });
    fireEvent.click(refreshBtn);

    await waitFor(() => {
      expect(rolesApiModule.getRoles).toHaveBeenCalled();
    });
  });

  it("renders dynamic modules in filter dropdown returned from GET /rbac/modules", async () => {
    vi.mocked(useAuth).mockReturnValue({
      user: mockAuthorizedUser,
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

    render(
      <QueryClientProvider client={queryClient}>
        <RolesPage />
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(screen.getByRole("option", { name: "Appointments" })).toBeDefined();
      expect(screen.getByRole("option", { name: "Billing & POS" })).toBeDefined();
    });
  });

  it("keeps customer permission aliases checked together and saves their removal together", async () => {
    vi.mocked(useAuth).mockReturnValue({
      user: mockAuthorizedUser,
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

    render(
      <QueryClientProvider client={queryClient}>
        <RolesPage />
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(screen.getAllByText("Custom Stylist").length).toBeGreaterThan(0);
    });
    fireEvent.click(screen.getByText("Custom Stylist"));
    expect(screen.getByText(/supporting lookup access is not automatically granted/i)).toBeDefined();

    const editAlias = screen.getByRole("checkbox", { name: "Edit Customers" }) as HTMLInputElement;
    const updateAlias = screen.getByRole("checkbox", { name: "Update Customers" }) as HTMLInputElement;
    expect(editAlias.checked).toBe(true);
    expect(updateAlias.checked).toBe(true);

    fireEvent.click(updateAlias);
    expect(editAlias.checked).toBe(false);
    expect(updateAlias.checked).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: /Save Permissions/i }));
    await waitFor(() => {
      expect(rolesApiModule.updateRolePermissions).toHaveBeenCalledWith(
        "role_2",
        { permissions: ["services.view"] },
      );
    });
  });

  it("keeps system-role permissions read-only and removes the save affordance", async () => {
    vi.mocked(useAuth).mockReturnValue({
      user: mockAuthorizedUser,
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

    render(
      <QueryClientProvider client={queryClient}>
        <RolesPage />
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(screen.getByText("System roles are read-only.")).toBeDefined();
    });
    expect(screen.queryByRole("button", { name: /Save Permissions/i })).toBeNull();
    expect(
      (screen.getByRole("checkbox", { name: "View Customers" }) as HTMLInputElement)
        .disabled,
    ).toBe(true);
  });

  it("handles empty dynamic modules array gracefully without crashing", async () => {
    vi.spyOn(rolesApiModule, "getPermissionModules").mockResolvedValue([]);

    vi.mocked(useAuth).mockReturnValue({
      user: mockAuthorizedUser,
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

    render(
      <QueryClientProvider client={queryClient}>
        <RolesPage />
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(screen.getByText(/All Modules/i)).toBeDefined();
    });
  });

  it("shows Create Custom Role button for user with roles.create", async () => {
    vi.mocked(useAuth).mockReturnValue({
      user: mockAuthorizedUser,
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

    render(
      <QueryClientProvider client={queryClient}>
        <RolesPage />
      </QueryClientProvider>
    );

    await waitFor(() => {
      const createButtons = screen.getAllByText("Create Custom Role");
      expect(createButtons.length).toBeGreaterThan(0);
    });
  });

  it("hides Create Custom Role button for user without roles.create", async () => {
    vi.mocked(useAuth).mockReturnValue({
      user: mockReadOnlyUser,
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

    render(
      <QueryClientProvider client={queryClient}>
        <RolesPage />
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(screen.queryByText("Create Custom Role")).toBeNull();
    });
  });

  it("triggers delete confirmation dialog and calls deleteRole on confirm", async () => {
    vi.mocked(useAuth).mockReturnValue({
      user: mockAuthorizedUser,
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

    render(
      <QueryClientProvider client={queryClient}>
        <RolesPage />
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(screen.getAllByText("Custom Stylist").length).toBeGreaterThan(0);
    });

    const deleteButton = screen.getByTitle("Delete Role");
    fireEvent.click(deleteButton);

    await waitFor(() => {
      expect(screen.getByText("Delete Custom Role")).toBeDefined();
    });

    const confirmButton = screen.getByRole("button", { name: "Deactivate" });
    fireEvent.click(confirmButton);

    await waitFor(() => {
      expect(rolesApiModule.deleteRole).toHaveBeenCalledWith("role_2");
    });
  });

  it("wires backend 422 MISSING_REQUIRED_PERMISSIONS and 503 CACHE_INVALIDATION_FAILED errors from RolesPage into RoleMatrixTable", async () => {
    vi.mocked(useAuth).mockReturnValue({
      user: mockAuthorizedUser,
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

    vi.spyOn(rolesApiModule, "updateRolePermissions").mockRejectedValueOnce({
      response: {
        status: 422,
        data: {
          code: "MISSING_REQUIRED_PERMISSIONS",
          message: "Missing prerequisite permissions.",
          details: {
            missingDependencies: [
              {
                parentKey: "finance.create",
                anyOf: ["finance.view", "finance.cash_register.view"],
                type: "conditional",
                reason: "Finance create requires view.",
              },
            ],
          },
        },
      },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <RolesPage />
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(screen.getAllByText("Custom Stylist").length).toBeGreaterThan(0);
    });
    fireEvent.click(screen.getByText("Custom Stylist"));
    fireEvent.click(screen.getByRole("checkbox", { name: "View Customers" }));
    fireEvent.click(screen.getByRole("button", { name: /Save Permissions/i }));

    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toContain("422 MISSING_REQUIRED_PERMISSIONS");
    });
    expect((screen.getByRole("checkbox", { name: "View Customers" }) as HTMLInputElement).checked).toBe(true);
  });

  it("wires backend 503 CACHE_INVALIDATION_FAILED from RolesPage into RoleMatrixTable and disables blind retry", async () => {
    vi.mocked(useAuth).mockReturnValue({
      user: mockAuthorizedUser,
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

    vi.spyOn(rolesApiModule, "updateRolePermissions").mockRejectedValueOnce({
      response: {
        status: 503,
        data: {
          code: "CACHE_INVALIDATION_FAILED",
          message: "Cache invalidation failed.",
        },
      },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <RolesPage />
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(screen.getAllByText("Custom Stylist").length).toBeGreaterThan(0);
    });
    fireEvent.click(screen.getByText("Custom Stylist"));
    fireEvent.click(screen.getByRole("checkbox", { name: "View Customers" }));
    fireEvent.click(screen.getByRole("button", { name: /Save Permissions/i }));

    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toContain("503 CACHE_INVALIDATION_FAILED");
    });
    expect((screen.getByRole("button", { name: /Save Permissions/i }) as HTMLButtonElement).disabled).toBe(true);
  });
});
