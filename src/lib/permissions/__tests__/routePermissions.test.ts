import { describe, it, expect } from "vitest";
import { routePermissions } from "../routePermissions";
import { hasAnyPermission, hasPermission, type PermissionType, type UserSession } from "../index";

function resolveRouteAllowed(pathname: string, permissions: string[]): boolean {
  const matchingKey = (Object.keys(routePermissions) as Array<keyof typeof routePermissions>)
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
});
