import type { Employee, StaffListContext } from "../types/employee.types";

const SERVICE_PROVIDER_CONTEXTS = new Set<StaffListContext>([
  "appointment_calendar",
  "appointment_booking",
  "service_execution",
]);

const NON_SERVICE_DESIGNATION_REGEX =
  /\b(manager|mgr|owner|founder|ceo|cfo|coo|admin|administrator|receptionist|front[\s-]?desk|cashier|billing|accountant|accounts|hr|human\s+resources|coordinator|telecaller|housekeeping|cleaner|janitor|security|guard|peon|helper|superadmin)\b/i;

const SERVICE_PROVIDER_DESIGNATION_REGEX =
  /\b(stylist|hairdresser|hair|colorist|colourist|barber|beautician|esthetician|aesthetician|therapist|makeup|make[\s-]?up|mua|pmu|nail|waxing|spa|facial|massage|laser|mehndi|mehendi|bridal|grooming|creative\s+director|apprentice|trainee|intern|technician|artist|specialist)\b/i;

export function isServiceProviderContext(context?: StaffListContext): boolean {
  return Boolean(context && SERVICE_PROVIDER_CONTEXTS.has(context));
}

/**
 * Mirrors backend `resolveStaffIsServiceProvider` for deterministic client-side fallback
 * and EmployeeForm auto-classification.
 */
export function resolveEmployeeIsServiceProvider(
  employee: Pick<Employee, "designation" | "isServiceProvider"> | null | undefined,
): boolean {
  if (!employee) return false;
  if (typeof employee.isServiceProvider === "boolean") {
    return employee.isServiceProvider;
  }

  const designation = String(employee.designation || "").trim();
  if (designation && NON_SERVICE_DESIGNATION_REGEX.test(designation)) {
    return false;
  }
  if (designation && SERVICE_PROVIDER_DESIGNATION_REGEX.test(designation)) {
    return true;
  }
  return true;
}

export function filterEmployeesByContext<
  T extends Pick<Employee, "designation" | "isServiceProvider">,
>(employees: T[], context?: StaffListContext): T[] {
  if (!Array.isArray(employees)) return [];
  if (!isServiceProviderContext(context)) return employees;
  return employees.filter((emp) => resolveEmployeeIsServiceProvider(emp));
}
