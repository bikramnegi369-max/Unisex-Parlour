import { PermissionType } from "./index";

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

