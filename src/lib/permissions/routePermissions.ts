import {
  hasAnyPermission,
  hasPermission,
  PermissionType,
  UserSession,
} from "./index";

/**
 * Maps frontend route path segments to their required permissions.
 * Keys should be the pathname sub-path or exact path (e.g. "/users", "/roles").
 * The guard will check if the user has the mapped permission to access the route.
 */
export const routePermissions = {
  "/dashboard": "dashboard.view",
  "/users": ["users.view", "users.create"],
  "/roles": "roles.view",
  "/branches": "branches.view",
  "/billing": "billing.view",
  "/billing/sales": ["billing.view", "billing.checkout"],
  "/expenses": "expenses.view",
  "/finance": [
    "finance.view",
    "finance.cash_register.view",
    "finance.transactions.view",
    "finance.audit.view",
    "finance.reports.export",
  ],
  "/reports": [
    "reports.revenue.view",
    "reports.performance.view",
    "reports.retention.view",
    "reports.inventory.view",
    "reports.services.view",
  ],
  "/customers": "customers.view",
  "/appointments": ["appointments.view", "appointments.create"],
  "/employees": "employees.view",
  "/leaves": "employees.leaves.view",
  "/attendance": "attendance.view",
  "/services": "services.view",
  "/services/categories": "services.view",
  "/memberships": "memberships.view",
  "/coupons": "coupons.view",
  "/loyalty": "loyalty.view",
  "/inventory": "inventory.view",
  // Procurement hub - requires either suppliers or orders permission
  "/suppliers": ["procurement.suppliers.view", "procurement.orders.view"],
  "/procurement": ["procurement.suppliers.view", "procurement.orders.view"],
  "/activity-logs": "logs.view",
  "/audit-logs": "logs.view",
  "/notifications": [
    "logs.view",
    "notifications.templates.view",
    "notifications.automations.manage",
  ],
  "/campaigns": ["campaigns.view", "finance.view"],
  "/marketing": ["campaigns.view", "finance.view"],
  "/subscriptions": "subscriptions.view",
  "/payroll": "payroll.view",
  "/incentives": ["incentives.view", "incentives.view.all"],
  "/settings": "settings.view",
} as const satisfies Record<string, PermissionType | readonly PermissionType[] | null>;

export type RoutePath = keyof typeof routePermissions;

// Pre-sort descending by key length so specific routes (e.g. /billing/sales) match before parent routes (/billing).
const SORTED_ROUTE_PATHS: RoutePath[] = (
  Object.keys(routePermissions) as RoutePath[]
).sort((a, b) => b.length - a.length);

/**
 * Resolves the most specific route key in routePermissions matching a pathname.
 */
export function matchRoutePermissionKey(pathname: string): RoutePath | undefined {
  return SORTED_ROUTE_PATHS.find(
    (path) => pathname === path || pathname.startsWith(path + "/"),
  );
}

/**
 * Evaluates whether an authenticated user is authorized for the given pathname.
 * Fails closed for unauthenticated users or unmapped routes.
 */
export function isRouteAuthorized(
  user: UserSession | null,
  pathname: string,
): boolean {
  if (!user) return false;
  const matchingKey = matchRoutePermissionKey(pathname);
  if (!matchingKey) return false;

  const requiredPermission = routePermissions[matchingKey];
  if (requiredPermission === null) return true;

  return Array.isArray(requiredPermission)
    ? hasAnyPermission(user, requiredPermission as PermissionType[])
    : hasPermission(user, requiredPermission as PermissionType);
}

export interface LandingRouteEntry {
  path: string;
  label: string;
}

/**
 * Priority-ordered navigable routes used to determine a user's default landing page
 * when logging in, visiting "/", or recovering from an unauthorized route.
 */
export const LANDING_ROUTE_PRIORITY: readonly LandingRouteEntry[] = [
  { path: "/dashboard", label: "Dashboard" },
  { path: "/appointments", label: "Appointments" },
  { path: "/billing", label: "Billing" },
  { path: "/billing/sales", label: "POS / Sales" },
  { path: "/customers", label: "Customers" },
  { path: "/attendance", label: "Attendance" },
  { path: "/leaves", label: "Leaves" },
  { path: "/services", label: "Services" },
  { path: "/employees", label: "Employees" },
  { path: "/inventory", label: "Inventory" },
  { path: "/procurement", label: "Procurement" },
  { path: "/expenses", label: "Expenses" },
  { path: "/finance", label: "Finance" },
  { path: "/incentives", label: "Incentives" },
  { path: "/payroll", label: "Payroll" },
  { path: "/reports", label: "Reports" },
  { path: "/subscriptions", label: "Subscriptions" },
  { path: "/memberships", label: "Memberships" },
  { path: "/coupons", label: "Coupons" },
  { path: "/loyalty", label: "Loyalty" },
  { path: "/users", label: "Users" },
  { path: "/roles", label: "Roles & Permissions" },
  { path: "/branches", label: "Branches" },
  { path: "/audit-logs", label: "Audit Logs" },
  { path: "/notifications", label: "Notifications" },
  { path: "/settings", label: "Settings" },
  { path: "/marketing/campaigns", label: "Campaigns" },
];

/**
 * Returns the highest-priority landing route entry the user is authorized to access,
 * or null if the user has no accessible routes.
 */
export function resolveDefaultRouteEntry(
  user: UserSession | null,
): LandingRouteEntry | null {
  if (!user || !Array.isArray(user.permissions)) return null;
  return (
    LANDING_ROUTE_PRIORITY.find((entry) =>
      isRouteAuthorized(user, entry.path),
    ) ?? null
  );
}

/**
 * Returns the highest-priority landing route path the user is authorized to access,
 * or null if the user has no accessible routes.
 */
export function resolveDefaultRoute(user: UserSession | null): string | null {
  return resolveDefaultRouteEntry(user)?.path ?? null;
}

/**
 * Validates a post-login redirect target against open-redirect vectors and the user's RBAC permissions.
 * Returns the sanitized target if safe and authorized; otherwise null.
 */
export function resolveSafeAuthorizedRedirect(
  redirectTo: string | null | undefined,
  user: UserSession | null,
): string | null {
  if (!redirectTo || !user) return null;
  const trimmed = redirectTo.trim();
  // Reject external URLs, protocol-relative URLs (//evil.com), and backslash tricks
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.startsWith("/\\")) {
    return null;
  }
  const pathname = trimmed.split(/[?#]/)[0];
  if (
    pathname === "/" ||
    pathname === "/login" ||
    pathname.startsWith("/activate")
  ) {
    return null;
  }
  return isRouteAuthorized(user, pathname) ? trimmed : null;
}

