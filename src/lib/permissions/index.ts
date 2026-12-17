import type { BranchAccess } from "@/types/branch";

export type PermissionType =
  | "dashboard.view"
  | "customers.view"
  | "customers.create"
  | "customers.edit"
  | "customers.update"
  | "customers.delete"
  | "appointments.view"
  | "appointments.create"
  | "appointments.edit"
  | "appointments.assign_staff"
  | "appointments.update_status"
  | "appointments.cancel"
  | "appointments.force_early_start"
  | "appointments.reschedule"
  | "appointments.delete"
  | "appointments.reminders.send"
  | "employees.view"
  | "employees.create"
  | "employees.edit"
  | "employees.update"
  | "employees.delete"
  | "employees.assign_branch"
  | "employees.assign_service"
  | "employees.leaves.view"
  | "employees.leaves.manage"
  | "attendance.view"
  | "attendance.punch"
  | "attendance.adjust"
  | "services.view"
  | "services.create"
  | "services.edit"
  | "services.update"
  | "services.delete"
  | "billing.view"
  | "billing.create"
  | "billing.checkout"
  | "billing.attribution.correct"
  | "billing.void"
  | "billing.refund"
  | "payments.view"
  | "payments.receive"
  | "payments.refund"
  | "finance.view"
  | "finance.cash_register.view"
  | "finance.create"
  | "finance.edit"
  | "finance.transactions.view"
  | "finance.audit.view"
  | "finance.reports.export"
  | "expenses.view"
  | "expenses.create"
  | "expenses.update"
  | "expenses.delete"
  | "inventory.view"
  | "inventory.create"
  | "inventory.adjust"
  | "inventory.consume"
  | "inventory.transfer"
  | "inventory.stocktake"
  | "procurement.suppliers.view"
  | "procurement.suppliers.manage"
  | "procurement.orders.view"
  | "procurement.orders.create"
  | "procurement.orders.update"
  | "procurement.invoices.manage"
  | "procurement.payments.manage"
  | "reports.revenue.view"
  | "reports.performance.view"
  | "reports.retention.view"
  | "reports.services.view"
  | "reports.inventory.view"
  | "reports.view"
  | "settings.view"
  | "settings.update"
  | "settings.backups"
  | "organizations.view"
  | "organizations.update"
  | "users.view"
  | "users.create"
  | "users.update"
  | "roles.view"
  | "roles.create"
  | "roles.update"
  | "roles.delete"
  | "branches.view"
  | "branches.create"
  | "branches.update"
  | "branches.delete"
  | "logs.view"
  | "subscriptions.view"
  | "subscriptions.sell"
  | "subscriptions.configure"
  | "subscriptions.redeem"
  | "subscriptions.otp_manual_override"
  | "memberships.view"
  | "memberships.configure"
  | "memberships.sell"
  | "loyalty.view"
  | "loyalty.configure"
  | "loyalty.adjust"
  | "coupons.view"
  | "coupons.configure"
  | "coupons.apply"
  | "payroll.view"
  | "payroll.structure.manage"
  | "payroll.calculate"
  | "payroll.approve"
  | "payroll.disburse"
  | "payroll.adjust"
  | "payroll.reverse"
  | "payroll.export"
  | "incentives.view"
  | "incentives.view.all"
  | "incentives.rules.manage"
  | "incentives.approve"
  | "incentives.payout.sync"
  | "incentives.fulfillment.confirm"
  | "incentives.fulfillment.correct"
  | "notifications.templates.view"
  | "notifications.templates.update"
  | "notifications.automations.manage"
  | "campaigns.view"
  | "campaigns.send";

export interface UserSession {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role: string; // Dynamic role representation to support future custom roles
  permissions: PermissionType[];
  /** The organization this user belongs to. */
  organizationId: string;
  /**
   * List of branches the user is authorized to access.
   * Users with organization-wide access typically receive access to all branches via the backend.
   * An empty array means no branch access has been granted yet.
   */
  branchAccess: BranchAccess[];
  /** If true, the user has access across all branches in the organization. */
  hasOrgWideAccess?: boolean;
}

// ---------------------------------------------------------------------------
// Permission Helpers
// ---------------------------------------------------------------------------

/**
 * Canonical bidirectional permission aliases.
 * Permanent mapping to ensure users with either legacy or canonical keys have full authorization.
 */
export const PERMISSION_ALIASES: Partial<Record<PermissionType, PermissionType[]>> = {
  "customers.update": ["customers.update", "customers.edit"],
  "customers.edit": ["customers.edit", "customers.update"],
};

export function resolvePermissionAliases(permission: PermissionType): PermissionType[] {
  return PERMISSION_ALIASES[permission] || [permission];
}

export function hasPermission(user: UserSession | null, permission: PermissionType): boolean {
  if (!user || !Array.isArray(user.permissions)) return false;
  const candidatePermissions = resolvePermissionAliases(permission);
  return candidatePermissions.some((p) => user.permissions.includes(p));
}

export function hasAnyPermission(user: UserSession | null, permissions: PermissionType[]): boolean {
  if (!user || !Array.isArray(user.permissions)) return false;
  return permissions.some((perm) => {
    const candidatePermissions = resolvePermissionAliases(perm);
    return candidatePermissions.some((p) => user.permissions.includes(p));
  });
}

export function hasAllPermissions(user: UserSession | null, permissions: PermissionType[]): boolean {
  if (!user || !Array.isArray(user.permissions)) return false;
  if (permissions.length === 0) return false;
  return permissions.every((perm) => {
    const candidatePermissions = resolvePermissionAliases(perm);
    return candidatePermissions.some((p) => user.permissions.includes(p));
  });
}

// ---------------------------------------------------------------------------
// Branch Access Helpers
// ---------------------------------------------------------------------------

/**
 * Returns true if the user has access to the given branch.
 * Users with organization-wide access always have access to all branches.
 */
export function hasBranchAccess(user: UserSession | null, branchId: string): boolean {
  if (!user) return false;
  if (hasOrgWideAccess(user)) return true;
  return user.branchAccess.some((b) => b.branchId === branchId && b.isActive);
}

/**
 * Returns the list of active branches the user is authorized to access.
 * For users with org-wide access, this returns all branches.
 */
export function getAccessibleBranches(user: UserSession | null): BranchAccess[] {
  if (!user) return [];
  return user.branchAccess.filter((b) => b.isActive);
}

/**
 * Returns true if the user has org-wide access across all branches.
 * This drives whether the "All Branches" switcher option is shown.
 */
export function hasOrgWideAccess(user: UserSession | null): boolean {
  if (!user) return false;
  return !!user.hasOrgWideAccess;
}
