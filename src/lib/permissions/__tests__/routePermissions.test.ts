import { describe, it, expect } from "vitest";
import {
  isRouteAuthorized,
  resolveDefaultRoute,
  resolveDefaultRouteEntry,
  resolveSafeAuthorizedRedirect,
  routePermissions,
} from "../routePermissions";
import {
  hasAnyPermission,
  hasPermission,
  type PermissionType,
  type UserSession,
} from "../index";

function resolveRouteAllowed(pathname: string, permissions: string[]): boolean {
  const matchingKey = (
    Object.keys(routePermissions) as Array<keyof typeof routePermissions>
  )
    .sort((a, b) => b.length - a.length)
    .find((path) => pathname === path || pathname.startsWith(path + "/"));

  if (!matchingKey) return false;
  const req = routePermissions[matchingKey];
  if (req === null) return true;
  const user = { permissions } as unknown as UserSession;
  return Array.isArray(req)
    ? hasAnyPermission(user, req as PermissionType[])
    : hasPermission(user, req as PermissionType);
}

const makeUser = (permissions: PermissionType[]): UserSession => ({
  id: "u-test",
  name: "Test User",
  email: "test@salon.com",
  role: "staff",
  organizationId: "org_1",
  branchAccess: [],
  permissions,
});

describe("routePermissions RBAC alignment", () => {
  it("allows billing.checkout without billing.view on /billing/sales/new while keeping /billing gated on billing.view", () => {
    expect(resolveRouteAllowed("/billing/sales/new", ["billing.checkout"])).toBe(true);
    expect(resolveRouteAllowed("/billing", ["billing.checkout"])).toBe(false);
    expect(resolveRouteAllowed("/billing", ["billing.view"])).toBe(true);
  });

  it("allows /notifications for any usable tab permission and denies when none present", () => {
    expect(resolveRouteAllowed("/notifications", ["logs.view"])).toBe(true);
    expect(resolveRouteAllowed("/notifications", ["notifications.templates.view"])).toBe(true);
    expect(resolveRouteAllowed("/notifications", ["notifications.automations.manage"])).toBe(true);
    expect(resolveRouteAllowed("/notifications", ["billing.view"])).toBe(false);
  });

  it("allows /marketing/campaigns for campaigns.view or finance.view", () => {
    expect(resolveRouteAllowed("/marketing/campaigns", ["campaigns.view"])).toBe(true);
    expect(resolveRouteAllowed("/marketing/campaigns", ["finance.view"])).toBe(true);
    expect(resolveRouteAllowed("/marketing/campaigns", ["billing.view"])).toBe(false);
  });

  it("isRouteAuthorized fails closed for unauthenticated users and unmapped routes", () => {
    expect(isRouteAuthorized(null, "/dashboard")).toBe(false);
    expect(isRouteAuthorized(makeUser(["dashboard.view"]), "/unknown-route")).toBe(false);
    expect(isRouteAuthorized(makeUser(["dashboard.view"]), "/dashboard")).toBe(true);
  });

  it("resolves default landing route by priority when user lacks dashboard.view", () => {
    expect(resolveDefaultRoute(makeUser(["dashboard.view", "appointments.view"]))).toBe("/dashboard");
    expect(resolveDefaultRoute(makeUser(["appointments.view"]))).toBe("/appointments");
    expect(resolveDefaultRoute(makeUser(["billing.checkout"]))).toBe("/billing/sales");
    expect(resolveDefaultRoute(makeUser(["settings.view"]))).toBe("/settings");
    expect(resolveDefaultRoute(makeUser([]))).toBeNull();
    expect(resolveDefaultRouteEntry(makeUser(["appointments.view"]))).toEqual({
      path: "/appointments",
      label: "Appointments",
    });
  });

  it("resolveSafeAuthorizedRedirect validates open redirects and RBAC permissions", () => {
    const stylist = makeUser(["appointments.view", "customers.view"]);

    expect(resolveSafeAuthorizedRedirect("/customers?page=2", stylist)).toBe("/customers?page=2");
    expect(resolveSafeAuthorizedRedirect("/settings", stylist)).toBeNull();
    expect(resolveSafeAuthorizedRedirect("https://evil.com", stylist)).toBeNull();
    expect(resolveSafeAuthorizedRedirect("//evil.com/dashboard", stylist)).toBeNull();
    expect(resolveSafeAuthorizedRedirect("/\\evil.com", stylist)).toBeNull();
    expect(resolveSafeAuthorizedRedirect("/login", stylist)).toBeNull();
  });
});
