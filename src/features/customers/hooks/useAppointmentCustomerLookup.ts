import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { hasPermission } from "@/lib/permissions";
import { getAppointmentCustomerLookup } from "../api/customers.api";

export function useAppointmentCustomerLookup(
  params: { branchId: string; search?: string; customerId?: string },
  enabled = true,
) {
  const { isAuthenticated, user } = useAuth();

  return useQuery({
    queryKey: ["appointment-booking", "customers", params],
    queryFn: () => getAppointmentCustomerLookup(params),
    enabled:
      enabled &&
      isAuthenticated &&
      hasPermission(user, "appointments.create") &&
      Boolean(params.branchId),
  });
}
