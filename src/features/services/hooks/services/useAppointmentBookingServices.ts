import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { hasPermission } from "@/lib/permissions";
import { getAppointmentBookingServices } from "../../api/services.api";

export function useAppointmentBookingServices(
  params: {
    branchId: string;
    customerGender?: "male" | "female" | "other" | "prefer_not_to_say";
  },
  enabled = true,
) {
  const { isAuthenticated, user } = useAuth();

  return useQuery({
    queryKey: ["appointment-booking", "services", params],
    queryFn: () => getAppointmentBookingServices(params),
    enabled:
      enabled &&
      isAuthenticated &&
      hasPermission(user, "appointments.create") &&
      Boolean(params.branchId),
  });
}
