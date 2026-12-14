import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import RoleMatrixTable from "../components/RoleMatrixTable";
import type { PermissionItem, Role } from "../types/roles.types";

afterEach(() => {
  cleanup();
});

vi.mock("@/features/auth/hooks/useAuth", () => ({
  useAuth: () => ({
    user: {
      id: "u1",
      role: "admin",
      permissions: ["roles.view", "roles.update"],
    },
  }),
}));

const baseRole: Role = {
  id: "r1",
  name: "custom_role",
  isSystem: false,
  permissions: [],
};

const permissionsWithDeps: PermissionItem[] = [
  {
    key: "finance.create",
    name: "Finance Create",
    module: "Finance",
    dependencies: {
      mandatory: [
        {
          anyOf: [
            { key: "finance.view", name: "Finance: View" },
            { key: "finance.cash_register.view", name: "Finance: View Cash Register" },
          ],
          reason: "Requires either finance.view or finance.cash_register.view.",
        },
      ],
      conditional: [],
      advisory: [],
    },
  },
  { key: "finance.view", name: "Finance: View", module: "Finance" },
  { key: "finance.cash_register.view", name: "Finance: View Cash Register", module: "Finance" },
  {
    key: "roles.update",
    name: "Roles Update",
    module: "Roles",
    dependencies: {
      mandatory: [],
      conditional: [
        {
          anyOf: [{ key: "roles.view", name: "Roles: View" }],
          conditionId: "unresolved_cond",
          conditionActive: null,
          conditionSource: "unresolved",
          reason: "Unresolved condition test.",
        },
      ],
      advisory: [
        {
          anyOf: [{ key: "roles.view", name: "Roles: View" }],
          reason: "UI requires roles.view.",
        },
      ],
    },
  },
  {
    key: "custom.legacy.action",
    name: "Custom Legacy Action",
    module: "Custom",
    isCanonical: false,
  },
  {
    key: "appointments.create",
    name: "Appointments: Create",
    module: "Appointments",
    isCanonical: true,
    dependencies: {
      mandatory: [],
      conditional: [],
      advisory: [
        {
          anyOf: [{ key: "appointments.view", name: "Appointments: View" }],
          reason: "Optional schedule visibility; booking uses scoped availability and server-side conflict validation.",
          unavailableImpact: "Full branch appointment list is not visible.",
        },
        {
          anyOf: [{ key: "employees.leaves.view", name: "Employees & Leaves: View" }],
          reason: "Optional HR leave visibility; staff availability already accounts for approved leaves.",
          unavailableImpact: "Detailed employee leave records are not visible.",
        },
      ],
    },
  },
  {
    key: "appointments.assign_staff",
    name: "Appointments: Assign Staff",
    module: "Appointments",
    isCanonical: true,
    dependencies: {
      mandatory: [],
      conditional: [],
      advisory: [
        {
          anyOf: [{ key: "employees.view", name: "Employees: View" }],
          reason: "Optional full staff profile visibility; staff assignment uses scoped eligible-staff lookup.",
          unavailableImpact: "Full employee profiles are not visible.",
        },
      ],
    },
  },
  { key: "appointments.view", name: "Appointments: View", module: "Appointments" },
  { key: "employees.leaves.view", name: "Employees & Leaves: View", module: "Employees" },
  { key: "employees.view", name: "Employees: View", module: "Employees" },
];

const renderMatrix = (overrides: Partial<React.ComponentProps<typeof RoleMatrixTable>> = {}) =>
  render(
    <RoleMatrixTable
      selectedRole={baseRole}
      allPermissions={permissionsWithDeps}
      currentPage={1}
      pageSize={50}
      onPageChange={vi.fn()}
      onPageSizeChange={vi.fn()}
      searchQuery=""
      onSearchChange={vi.fn()}
      selectedModule=""
      onModuleChange={vi.fn()}
      onSavePermissions={vi.fn()}
      isSaving={false}
      {...overrides}
    />,
  );

describe("RoleMatrixTable immediate dependency-aware UX", () => {
  it("immediately displays missing mandatory dependencies on selection, resolves when prerequisite selected, and restores on deselect", () => {
    renderMatrix();
    fireEvent.click(screen.getByLabelText("Finance Create"));
    expect((screen.getByLabelText("Finance Create") as HTMLInputElement).checked).toBe(true);
    expect(screen.getByLabelText("Dependency Summary").textContent).toContain("1 missing mandatory requirement(s)");
    expect((screen.getByRole("button", { name: /Save Permissions/i }) as HTMLButtonElement).disabled).toBe(true);

    // Selecting one anyOf alternative immediately resolves the warning
    fireEvent.click(screen.getByRole("checkbox", { name: "Finance: View Cash Register" }));
    expect(screen.queryByLabelText("Dependency Summary")).toBeNull();
    expect((screen.getByRole("button", { name: /Save Permissions/i }) as HTMLButtonElement).disabled).toBe(false);

    // Deselecting restores the warning immediately
    fireEvent.click(screen.getByRole("checkbox", { name: "Finance: View Cash Register" }));
    expect(screen.getByLabelText("Dependency Summary").textContent).toContain("1 missing mandatory requirement(s)");
  });

  it("opens explicit resolution dialog via Review missing permissions and adds only on confirmation", () => {
    renderMatrix();
    fireEvent.click(screen.getByLabelText("Finance Create"));
    fireEvent.click(screen.getAllByRole("button", { name: "Review missing permissions" })[0]);
    expect(screen.getByRole("dialog", { name: "Resolve Missing Permissions for Finance Create" })).toBeTruthy();

    // Cancel leaves prerequisites unselected
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect((screen.getByRole("checkbox", { name: "Finance: View" }) as HTMLInputElement).checked).toBe(false);

    // Confirm adds selected prerequisite
    fireEvent.click(screen.getAllByRole("button", { name: "Review missing permissions" })[0]);
    fireEvent.click(screen.getByRole("button", { name: "Add required permissions" }));
    expect((screen.getByRole("checkbox", { name: "Finance: View" }) as HTMLInputElement).checked).toBe(true);
    expect(screen.queryByLabelText("Dependency Summary")).toBeNull();
  });

  it("displays advisory and unresolved conditional dependencies as non-blocking", () => {
    renderMatrix();
    fireEvent.click(screen.getByLabelText("Roles Update"));
    expect(screen.getByLabelText("Dependency Summary").textContent).toContain("1 unresolved conditional (non-blocking)");
    expect(screen.getByLabelText("Dependency Summary").textContent).toContain("1 advisory recommendation(s)");
    expect((screen.getByRole("button", { name: /Save Permissions/i }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("displays backend 422 MISSING_REQUIRED_PERMISSIONS error details", () => {
    renderMatrix({
      saveError: {
        response: {
          data: {
            code: "MISSING_REQUIRED_PERMISSIONS",
            details: {
              missingDependencies: [
                {
                  parentKey: "finance.create",
                  anyOf: ["finance.view", "finance.cash_register.view"],
                  type: "mandatory",
                  reason: "Missing finance view.",
                },
              ],
            },
          },
        },
      },
    });
    const alert = screen.getByRole("alert");
    expect(alert.textContent).toContain("422 MISSING_REQUIRED_PERMISSIONS");
    expect(alert.textContent).toContain("finance.create");
  });

  it("displays unclassified DB-only permissions distinctly without blocking selection", () => {
    renderMatrix();
    expect(screen.getByText("Unclassified (DB-only)")).toBeTruthy();
    fireEvent.click(screen.getByLabelText("Custom Legacy Action"));
    expect((screen.getByLabelText("Custom Legacy Action") as HTMLInputElement).checked).toBe(true);
  });

  it("displays 503 CACHE_INVALIDATION_FAILED partial-success warning without prompting retry", () => {
    renderMatrix({
      saveError: {
        response: {
          data: {
            code: "CACHE_INVALIDATION_FAILED",
          },
        },
      },
    });
    const alert = screen.getByRole("alert");
    expect(alert.textContent).toContain("503 CACHE_INVALIDATION_FAILED");
    expect(alert.textContent).toContain("Do not retry saving");
  });

  it("manages dialog focus: initial focus, Tab/Shift+Tab trap, Escape close, and focus restoration", async () => {
    renderMatrix();
    fireEvent.click(screen.getByLabelText("Finance Create"));
    const trigger = screen.getAllByRole("button", { name: "Review missing permissions" })[0];
    trigger.focus();
    fireEvent.click(trigger);

    const dialog = screen.getByRole("dialog", { name: "Resolve Missing Permissions for Finance Create" });
    const firstRadio = dialog.querySelectorAll("input[type='radio']")[0] as HTMLElement;
    const confirmBtn = screen.getByRole("button", { name: "Add required permissions" });

    // Initial focus enters dialog
    expect(document.activeElement).toBe(firstRadio);

    // Shift+Tab from first element wraps to last element
    fireEvent.keyDown(dialog, { key: "Shift", shiftKey: true });
    fireEvent.keyDown(dialog, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(confirmBtn);

    // Tab from last element wraps to first element
    fireEvent.keyDown(dialog, { key: "Tab", shiftKey: false });
    expect(document.activeElement).toBe(firstRadio);

    // Escape closes dialog and restores focus to trigger
    fireEvent.keyDown(dialog, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    await new Promise((r) => setTimeout(r, 30));
    expect(document.activeElement).toBe(trigger);
  });

  it("displays advisory guidance for appointments.create without blocking Save or auto-selecting", () => {
    renderMatrix();
    fireEvent.click(screen.getByLabelText("Appointments: Create"));
    expect(screen.getByLabelText("Dependency Summary").textContent).toContain("2 advisory recommendation(s)");
    expect((screen.getByRole("button", { name: /Save Permissions/i }) as HTMLButtonElement).disabled).toBe(false);
    expect((screen.getByRole("checkbox", { name: "Appointments: View" }) as HTMLInputElement).checked).toBe(false);
    expect((screen.getByRole("checkbox", { name: "Employees & Leaves: View" }) as HTMLInputElement).checked).toBe(false);
  });

  it("displays advisory guidance for appointments.assign_staff without blocking Save or auto-selecting", () => {
    renderMatrix();
    fireEvent.click(screen.getByLabelText("Appointments: Assign Staff"));
    expect(screen.getByLabelText("Dependency Summary").textContent).toContain("1 advisory recommendation(s)");
    expect((screen.getByRole("button", { name: /Save Permissions/i }) as HTMLButtonElement).disabled).toBe(false);
    expect((screen.getByRole("checkbox", { name: "Employees: View" }) as HTMLInputElement).checked).toBe(false);
  });

  it("allows inline cross-module dependency selection and preserves selection when source is deselected", () => {
    renderMatrix();
    fireEvent.click(screen.getByLabelText("Appointments: Create"));

    // Inline cross-module checkbox appears immediately without navigating
    const inlineLeaveCheckbox = screen.getByLabelText(
      "Select Employees & Leaves: View for Appointments: Create",
    ) as HTMLInputElement;
    expect(inlineLeaveCheckbox.checked).toBe(false);

    // Select inline cross-module dependency
    fireEvent.click(inlineLeaveCheckbox);
    expect(
      (screen.getByRole("checkbox", { name: "Employees & Leaves: View" }) as HTMLInputElement).checked,
    ).toBe(true);

    // Deselecting source permission preserves independently selected dependency
    fireEvent.click(screen.getByLabelText("Appointments: Create"));
    expect(
      (screen.getByRole("checkbox", { name: "Employees & Leaves: View" }) as HTMLInputElement).checked,
    ).toBe(true);
  });

  it("allows inline anyOf selection for finance.create without duplicate permission keys on save", () => {
    const onSavePermissions = vi.fn();
    renderMatrix({ onSavePermissions });
    fireEvent.click(screen.getByLabelText("Finance Create"));

    const inlineCashReg = screen.getByLabelText(
      "Select Finance: View Cash Register for Finance Create",
    ) as HTMLInputElement;
    fireEvent.click(inlineCashReg);
    expect((screen.getByRole("button", { name: /Save Permissions/i }) as HTMLButtonElement).disabled).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: /Save Permissions/i }));
    expect(onSavePermissions).toHaveBeenCalledTimes(1);
    const savedPerms = onSavePermissions.mock.calls[0][0] as string[];
    expect(savedPerms).toEqual(["finance.create", "finance.cash_register.view"]);
    expect(new Set(savedPerms).size).toBe(savedPerms.length);
  });
});
