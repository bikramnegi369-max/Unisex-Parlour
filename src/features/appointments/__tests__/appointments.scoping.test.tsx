// @vitest-environment jsdom
import { describe, it, expect } from "vitest";
import { hasAllPermissions, hasAnyPermission, hasPermission, UserSession } from "@/lib/permissions";
import { getScopeQueryKey } from "@/lib/api/queryKeys";
import { routePermissions } from "@/lib/permissions/routePermissions";
import { createAppointmentSchema } from "../schemas/appointment.schema";

describe("Appointments Branch Scoping & RBAC Verification", () => {
  it("verifies permissions are checked independently", () => {
    const user: UserSession = {
      id: "usr_1",
      name: "Receptionist",
      email: "staff@parlour.com",
      role: "Staff",
      permissions: ["appointments.view", "appointments.create"],
      organizationId: "org_1",
      branchAccess: [{ branchId: "br_1", branchName: "Main", isActive: true }],
    };

    expect(hasPermission(user, "appointments.view")).toBe(true);
    expect(hasPermission(user, "appointments.create")).toBe(true);
    expect(hasPermission(user, "appointments.edit")).toBe(false);
    expect(hasPermission(user, "appointments.update_status")).toBe(false);
    expect(hasPermission(user, "appointments.cancel")).toBe(false);
    expect(hasPermission(user, "appointments.delete")).toBe(false);
  });

  it("keeps appointment edit, reschedule, staff assignment, status and cancellation permissions separate", () => {
    const editOnly: UserSession = {
      id: "usr_edit",
      name: "Editor",
      email: "edit@parlour.com",
      role: "Staff",
      permissions: ["appointments.edit"],
      organizationId: "org_1",
      branchAccess: [],
    };

    expect(hasPermission(editOnly, "appointments.edit")).toBe(true);
    expect(hasPermission(editOnly, "appointments.reschedule")).toBe(false);
    expect(hasPermission(editOnly, "appointments.assign_staff")).toBe(false);
    expect(hasPermission(editOnly, "appointments.update_status")).toBe(false);
    expect(hasPermission(editOnly, "appointments.cancel")).toBe(false);
  });

  it("fails closed for an empty frontend ALL-permission list", () => {
    const user: UserSession = {
      id: "usr_any",
      name: "Staff",
      email: "staff@parlour.com",
      role: "Staff",
      permissions: ["appointments.view"],
      organizationId: "org_1",
      branchAccess: [],
    };

    expect(hasAllPermissions(user, [])).toBe(false);
  });

  it("allows the users create route while preserving users.view directory access separately", () => {
    const createOnly: UserSession = {
      id: "usr_create",
      name: "Creator",
      email: "create@parlour.com",
      role: "Staff",
      permissions: ["users.create"],
      organizationId: "org_1",
      branchAccess: [],
    };
    const requirements = routePermissions["/users"];

    expect(Array.isArray(requirements)).toBe(true);
    if (Array.isArray(requirements)) {
      expect(hasAnyPermission(createOnly, [...requirements])).toBe(true);
    }
    expect(hasPermission(createOnly, "users.view")).toBe(false);
  });

  it("keeps role-matrix access tied to roles.view in the existing frontend contract", () => {
    const updateOnly: UserSession = {
      id: "usr_role_update",
      name: "Role Editor",
      email: "role-edit@parlour.com",
      role: "Staff",
      permissions: ["roles.update"],
      organizationId: "org_1",
      branchAccess: [],
    };

    expect(hasPermission(updateOnly, "roles.update")).toBe(true);
    expect(hasPermission(updateOnly, "roles.view")).toBe(false);
    expect(routePermissions["/roles"]).toBe("roles.view");
  });

  it("requires memberships.sell independently of billing.checkout for membership sales", () => {
    const checkoutOnly: UserSession = {
      id: "usr_checkout",
      name: "Checkout Clerk",
      email: "checkout@parlour.com",
      role: "Staff",
      permissions: ["billing.checkout"],
      organizationId: "org_1",
      branchAccess: [],
    };
    const membershipSeller: UserSession = {
      ...checkoutOnly,
      id: "usr_seller",
      permissions: ["memberships.sell"],
    };

    expect(hasPermission(checkoutOnly, "memberships.sell")).toBe(false);
    expect(hasPermission(membershipSeller, "memberships.sell")).toBe(true);
  });

  it("verifies Owner role receives no automatic permission bypass", () => {
    const ownerWithoutPermission: UserSession = {
      id: "usr_owner_1",
      name: "Owner",
      email: "owner@parlour.com",
      role: "Owner",
      permissions: ["appointments.view"],
      organizationId: "org_1",
      branchAccess: [],
    };

    expect(hasPermission(ownerWithoutPermission, "appointments.view")).toBe(true);
    expect(hasPermission(ownerWithoutPermission, "appointments.create")).toBe(false);
    expect(hasPermission(ownerWithoutPermission, "appointments.delete")).toBe(false);
  });

  it("allows appointment creation access without granting schedule visibility", () => {
    const createOnlyUser: UserSession = {
      id: "usr_creator_1",
      name: "Booking Clerk",
      email: "clerk@parlour.com",
      role: "Staff",
      permissions: ["appointments.create"],
      organizationId: "org_1",
      branchAccess: [{ branchId: "br_1", branchName: "Main", isActive: true }],
    };
    const routeRequirements = routePermissions["/appointments"];

    expect(Array.isArray(routeRequirements)).toBe(true);
    if (Array.isArray(routeRequirements)) {
      expect(hasAnyPermission(createOnlyUser, [...routeRequirements])).toBe(true);
    }
    expect(hasPermission(createOnlyUser, "appointments.view")).toBe(false);
  });

  it("generates correct branch-scoped and org-wide query keys with multi-field filters", () => {
    const filters = {
      search: "John",
      status: "scheduled",
      bookingType: "advance",
      staffId: "emp_10",
      startDate: "2026-08-01",
      endDate: "2026-08-31",
    };

    const branchKey = getScopeQueryKey("appointments", "br_100", [filters]);
    expect(branchKey).toEqual(["appointments", { scope: "branch", branchId: "br_100" }, filters]);

    const orgKey = getScopeQueryKey("appointments", null, [filters]);
    expect(orgKey).toEqual(["appointments", { scope: "organization" }, filters]);

    const allBranchesKey = getScopeQueryKey("appointments", "all", [filters]);
    expect(allBranchesKey).toEqual(["appointments", { scope: "organization" }, filters]);
  });

  it("fails mutation payload validation if branchId is missing or empty", () => {
    const invalidPayload = {
      branchId: "",
      customerId: "cust_123",
      serviceIds: ["srv_1"],
      date: "2026-08-15",
      startTime: "10:30",
      bookingType: "advance",
    };

    const result = createAppointmentSchema.safeParse(invalidPayload);
    expect(result.success).toBe(false);
    if (!result.success) {
      const branchError = result.error.format().branchId;
      expect(branchError?._errors.length).toBeGreaterThan(0);
    }
  });

  it("succeeds mutation payload validation when explicit branchId is provided", () => {
    const validPayload = {
      branchId: "br_target_999",
      customerId: "cust_123",
      serviceIds: ["srv_1"],
      date: "2026-08-15",
      startTime: "10:30",
      bookingType: "advance",
    };

    const result = createAppointmentSchema.safeParse(validPayload);
    expect(result.success).toBe(true);
  });
});
