import { useQuery } from "@tanstack/react-query";
import { getSubscriptions } from "../api/subscriptions.api";
import type { GetSubscriptionsParams } from "../types/subscription.types";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { hasPermission } from "@/lib/permissions";

export function useSubscriptions(
  params: GetSubscriptionsParams = {},
  options?: { enabled?: boolean }
) {
  const { user, isAuthenticated } = useAuth();
  const canView = hasPermission(user, "subscriptions.view");

  return useQuery({
    queryKey: ["subscriptions", "list", params],
    queryFn: () => getSubscriptions(params),
    enabled: isAuthenticated && canView && options?.enabled !== false,
  });
}
