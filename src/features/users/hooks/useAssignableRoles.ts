import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { hasPermission } from "@/lib/permissions";
import { getAssignableRoles } from "../api/users.api";

type UserRolePermission = "users.create" | "users.update";

export function useAssignableRoles(
  enabled: boolean,
  requiredPermission: UserRolePermission,
) {
  const { isAuthenticated, user } = useAuth();
  const permissionsKey = [...(user?.permissions || [])]
    .map(String)
    .sort()
    .join(",");
  const organizationId = user?.organizationId || "none";
  const callerId = user?.id || "anonymous";

  return useQuery({
    queryKey: [
      "users",
      "assignable-roles",
      organizationId,
      callerId,
      requiredPermission,
      permissionsKey,
    ],
    queryFn: getAssignableRoles,
    enabled:
      enabled &&
      isAuthenticated &&
      hasPermission(user, requiredPermission),
    staleTime: 5 * 60 * 1000,
  });
}
