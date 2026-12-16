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
  {
    key: "finance.edit",
    name: "Finance Edit",
    module: "Finance",
    dependencies: {
      mandatory: [
        {
          anyOf: [
            { key: "finance.view", name: "Finance: View" },
            { key: "finance.cash_register.view", name: "Finance: View Cash Register" },
          ],
          reason: "Cash-register edits also require finance.view or finance.cash_register.view.",
        },
      ],
      conditional: [],
      advisory: [],
    },
  },
  { key: "finance.view", name: "Finance: View", module: "Finance" },
  { key: "finance.cash_register.view", name: "Finance: View Cash Register", module: "Finance" },
  {
    key: "roles.view",
    name: "Roles: View",
    module: "Roles",
  },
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
    expect((screen.getByRole("button", { name: /Save Permissions/i }) as HTMLButtonElement).disabled).toBe(true);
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

  it("deduplicates shared target checkboxes across multiple selected permissions while preserving explanations", () => {
    renderMatrix();
    fireEvent.click(screen.getByLabelText("Finance Create"));
    fireEvent.click(screen.getByLabelText("Finance Edit"));

    // Only Finance Create renders the inline checkbox for Finance: View
    expect(screen.getByLabelText("Select Finance: View for Finance Create")).toBeTruthy();
    expect(screen.queryByLabelText("Select Finance: View for Finance Edit")).toBeNull();
    // Finance Edit still preserves explanation and references the shared control
    expect(screen.getByText(/Cash-register edits also require/)).toBeTruthy();
    expect(screen.getAllByText(/Shared control in Finance Create/).length).toBeGreaterThan(0);
  });

  it("displays unresolved conditional explanation cleanly and preserves selections across 422 refetch", () => {
    const props: React.ComponentProps<typeof RoleMatrixTable> = {
      selectedRole: baseRole,
      allPermissions: permissionsWithDeps,
      currentPage: 1,
      pageSize: 50,
      onPageChange: vi.fn(),
      onPageSizeChange: vi.fn(),
      searchQuery: "",
      onSearchChange: vi.fn(),
      selectedModule: "",
      onModuleChange: vi.fn(),
      onSavePermissions: vi.fn(),
      isSaving: false,
    };
    const { rerender } = render(<RoleMatrixTable {...props} />);

    fireEvent.click(screen.getByLabelText("Roles Update"));
    expect(screen.getByText(/Condition status could not be evaluated; non-blocking\./)).toBeTruthy();

    // Simulate a 422 error alongside a fresh selectedRole object reference
    rerender(
      <RoleMatrixTable
        {...props}
        selectedRole={{ ...baseRole }}
        saveError={{ response: { status: 422, data: { code: "MISSING_REQUIRED_PERMISSIONS", missingDependencies: [] } } }}
      />,
    );
    expect((screen.getByLabelText("Roles Update") as HTMLInputElement).checked).toBe(true);
  });

  it("displays workflow, endpoint-scoped informational note, and module fallback across paginated views", () => {
    const paginatedOnlySource: PermissionItem[] = [
      {
        key: "appointments.update_status",
        name: "Appointments: Update Status",
        module: "Appointments",
        dependencies: {
          mandatory: [],
          conditional: [
            {
              anyOf: [{ key: "subscriptions.redeem", name: "Subscriptions: Redeem" }],
              conditionId: "subscription_completion_workflow",
              conditionActive: true,
              conditionSource: "route_contract",
              reason: "Required only when completing an appointment using a customer subscription.",
            },
          ],
          advisory: [],
        },
      },
    ];
    renderMatrix({ allPermissions: paginatedOnlySource });
    fireEvent.click(screen.getByLabelText("Appointments: Update Status"));
    expect(screen.getByText(/Workflow: Subscription Completion Workflow/)).toBeTruthy();
    expect(screen.getByText(/Endpoint\/workflow-scoped \(informational\)/)).toBeTruthy();
    expect(screen.getByText(/Module: Subscriptions/)).toBeTruthy();
  });

  it("requires explicit administrator confirmation when saving removal of a prerequisite for a selected permission", () => {
    const onSavePermissions = vi.fn();
    renderMatrix({
      selectedRole: {
        ...baseRole,
        permissions: ["roles.update", "roles.view"],
      },
      onSavePermissions,
    });

    fireEvent.click(screen.getByLabelText("Roles: View"));
    fireEvent.click(screen.getByRole("button", { name: /Save Permissions/i }));

    expect(onSavePermissions).not.toHaveBeenCalled();
    const dialog = screen.getByRole("dialog", { name: "Confirm Prerequisite Removal" });
    expect(dialog.textContent).toContain("Roles Update");

    // Cancel keeps changes unsaved
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onSavePermissions).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();

    // Confirm saves
    fireEvent.click(screen.getByRole("button", { name: /Save Permissions/i }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm and save" }));
    expect(onSavePermissions).toHaveBeenCalledWith(["roles.update"]);
  });

  it("evaluates dependencies across pagination when dependencyCatalog contains off-page permissions", () => {
    const page1Only = permissionsWithDeps.filter((p) => p.key === "roles.view");
    renderMatrix({
      allPermissions: page1Only,
      dependencyCatalog: permissionsWithDeps,
      selectedRole: {
        ...baseRole,
        permissions: ["finance.create"],
      },
    });
    expect(screen.getByLabelText("Dependency Summary").textContent).toContain("1 missing mandatory requirement(s)");
    expect((screen.getByRole("button", { name: /Save Permissions/i }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("reveals cross-module relationship explorer for appointments.view, appointments.create, and billing.checkout without silent grants or blocking", () => {
    const onSavePermissions = vi.fn();
    const explorerCatalog: PermissionItem[] = [
      ...permissionsWithDeps,
      {
        key: "billing.checkout",
        name: "Billing & POS: Checkout",
        module: "Billing & POS",
        dependencies: {
          mandatory: [],
          conditional: [
            {
              anyOf: [{ key: "coupons.apply", name: "Coupons: Apply" }],
              conditionId: "invoice_coupon_workflow",
              conditionActive: true,
              conditionSource: "route_contract",
              reason: "Required only when applying or removing coupons on an invoice.",
            },
          ],
          advisory: [
            {
              anyOf: [{ key: "payments.receive", name: "Payments: Receive" }],
              reason: "Checkout does not grant payment-recording authority.",
            },
          ],
        },
      },
      { key: "coupons.apply", name: "Coupons: Apply", module: "Coupons" },
      { key: "payments.receive", name: "Payments: Receive", module: "Payments" },
      { key: "customers.view", name: "Customers: View", module: "Customers" },
      { key: "services.view", name: "Services: View", module: "Services" },
    ];

    const relsMap: NonNullable<React.ComponentProps<typeof RoleMatrixTable>["relationshipsByPermission"]> = {
      "appointments.view": [
        {
          anyOf: [{ key: "appointments.create", name: "Appointments: Create", module: "Appointments" }],
          category: "action_permission",
          relationshipLabel: "Action-specific permission",
          formalClassification: "informational",
          reason: "Enables New Appointment booking actions from calendar.",
          evidence: "AppointmentsClient.tsx",
          status: "verified",
        },
      ],
      "appointments.create": [
        {
          anyOf: [{ key: "customers.view", name: "Customers: View", module: "Customers" }],
          category: "supporting_lookup",
          relationshipLabel: "Supporting lookup",
          formalClassification: "informational",
          reason: "Booking uses scoped /booking-lookups/customers; grant customers.view only for full profiles.",
          evidence: "appointment.router.js",
          status: "verified",
        },
        {
          anyOf: [{ key: "services.view", name: "Services: View", module: "Services" }],
          category: "supporting_lookup",
          relationshipLabel: "Supporting lookup",
          formalClassification: "informational",
          reason: "Booking uses scoped /booking-lookups/services.",
          evidence: "appointment.router.js",
          status: "verified",
        },
      ],
      "billing.checkout": [
        {
          anyOf: [{ key: "customers.view", name: "Customers: View", module: "Customers" }],
          category: "supporting_lookup",
          relationshipLabel: "Supporting lookup",
          formalClassification: "informational",
          reason: "Loads POS customer search when permitted.",
          evidence: "SalesWorkspaceView.tsx",
          status: "verified",
        },
      ],
    };

    const page1Only = explorerCatalog.filter((p) => p.key === "appointments.view");
    const { rerender } = render(
      <RoleMatrixTable
        selectedRole={baseRole}
        allPermissions={page1Only}
        dependencyCatalog={explorerCatalog}
        relationshipsByPermission={relsMap}
        currentPage={1}
        pageSize={50}
        onPageChange={vi.fn()}
        onPageSizeChange={vi.fn()}
        searchQuery=""
        onSearchChange={vi.fn()}
        selectedModule=""
        onModuleChange={vi.fn()}
        onSavePermissions={onSavePermissions}
        isSaving={false}
      />,
    );

    // 1. Selecting appointments.view reveals its relationships inline even when target is off-page
    fireEvent.click(screen.getByLabelText("Appointments: View"));
    expect(screen.getByText(/Cross-Module & Workflow Relationships \(Non-blocking\)/)).toBeTruthy();
    expect(screen.getByText(/Enables New Appointment booking actions/)).toBeTruthy();

    // Informational relationship does NOT block Save and does NOT auto-select appointments.create
    const saveBtn = screen.getByRole("button", { name: /Save Permissions/i }) as HTMLButtonElement;
    expect(saveBtn.disabled).toBe(false);
    const apptCreateInline = screen.getByLabelText("Select Appointments: Create for Appointments: View") as HTMLInputElement;
    expect(apptCreateInline.checked).toBe(false);

    // Explicitly select appointments.create inline (cross-page)
    fireEvent.click(apptCreateInline);
    expect((screen.getByLabelText("Select Appointments: Create for Appointments: View") as HTMLInputElement).checked).toBe(true);

    // 2. Render full page -> select appointments.create & billing.checkout cleanly on a fresh role
    rerender(
      <RoleMatrixTable
        selectedRole={{ ...baseRole, id: "r-fresh" }}
        allPermissions={explorerCatalog}
        dependencyCatalog={explorerCatalog}
        relationshipsByPermission={relsMap}
        currentPage={1}
        pageSize={50}
        onPageChange={vi.fn()}
        onPageSizeChange={vi.fn()}
        searchQuery=""
        onSearchChange={vi.fn()}
        selectedModule=""
        onModuleChange={vi.fn()}
        onSavePermissions={onSavePermissions}
        isSaving={false}
      />,
    );

    fireEvent.click(screen.getByLabelText("Appointments: Create"));
    fireEvent.click(screen.getByLabelText("Billing & POS: Checkout"));
    expect(screen.getByText(/Booking uses scoped \/booking-lookups\/customers/)).toBeTruthy();
    expect(screen.getByText(/Loads POS customer search when permitted/)).toBeTruthy();
    expect(screen.getByLabelText("Select Customers: View for Appointments: Create")).toBeTruthy();
    expect(screen.queryByLabelText("Select Customers: View for Billing & POS: Checkout")).toBeNull();
    expect(screen.getAllByText(/Shared control in Appointments: Create/).length).toBeGreaterThan(0);

    // Explicitly select customers.view inline, then remove appointments.create -> customers.view remains selected
    fireEvent.click(screen.getByLabelText("Select Customers: View for Appointments: Create"));
    fireEvent.click(screen.getByLabelText("Appointments: Create"));
    expect((screen.getByRole("checkbox", { name: "Customers: View" }) as HTMLInputElement).checked).toBe(true);

    // Switching role resets expanded state cleanly
    rerender(
      <RoleMatrixTable
        selectedRole={{ ...baseRole, id: "r2", name: "other_role", permissions: [] }}
        allPermissions={explorerCatalog}
        dependencyCatalog={explorerCatalog}
        relationshipsByPermission={relsMap}
        currentPage={1}
        pageSize={50}
        onPageChange={vi.fn()}
        onPageSizeChange={vi.fn()}
        searchQuery=""
        onSearchChange={vi.fn()}
        selectedModule=""
        onModuleChange={vi.fn()}
        onSavePermissions={onSavePermissions}
        isSaving={false}
      />,
    );
    expect(screen.queryByText(/Cross-Module & Workflow Relationships/)).toBeNull();
  });

  it("renders Pending Product Decision visibly, keeps catalog total accurate under filter, and opens cross-page blocking dialog", () => {
    const campaignPerm: PermissionItem = {
      key: "campaigns.view",
      name: "Campaigns: View Campaigns",
      module: "Campaigns",
      isCanonical: true,
    };
    const fullCatalog: PermissionItem[] = [
      ...permissionsWithDeps,
      campaignPerm,
    ];
    const filteredSlice = [campaignPerm];
    const relsMap: NonNullable<React.ComponentProps<typeof RoleMatrixTable>["relationshipsByPermission"]> = {
      "campaigns.view": [
        {
          anyOf: [{ key: "finance.view", name: "Finance: View", module: "Finance" }],
          category: "or_alternative",
          relationshipLabel: "OR alternative (anyOf)",
          formalClassification: "informational",
          reason: "UNRESOLVED PO DECISION: campaign GET allows campaigns.view OR finance.view.",
          evidence: "backend/src/routers/marketing/campaign.routes.js",
          status: "pending_product_decision",
        },
      ],
    };

    renderMatrix({
      selectedRole: { ...baseRole, permissions: ["finance.create", "finance.edit"] },
      allPermissions: filteredSlice,
      dependencyCatalog: fullCatalog,
      relationshipsByPermission: relsMap,
      meta: { total: 1, page: 1, limit: 10, totalPages: 1 },
    });

    // Header badge uses catalog total rather than filtered page count (2 / 13 active, not 2 / 1 active)
    expect(screen.getByLabelText("Active permissions count").textContent).toBe(
      `2 / ${fullCatalog.length} active`,
    );

    // Cross-page blocking Review button opens dialog for off-page finance.create
    fireEvent.click(screen.getByRole("button", { name: /Review missing permissions/i }));
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.getByText(/Resolve Missing Permissions for Finance Create/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Cancel/i }));

    // Selecting campaigns.view renders Pending Product Decision badge without blocking Save
    fireEvent.click(screen.getByLabelText("Campaigns: View Campaigns"));
    expect(screen.getByText("Pending Product Decision")).toBeTruthy();
  });
});
